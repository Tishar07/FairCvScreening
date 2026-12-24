import json
import re
import unicodedata
from typing import Any

from google.genai import types
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from models.Department import Department
from models.Skill import Skill
from schemas.job_schema import StructuredJobExtraction
from services.geminiOcr_services import gemini_client

GEMINI_JOB_MODEL = "gemini-2.5-flash-lite"

IMPORTANCE_WEIGHTS = {
    "Required": 5,
    "Preferred": 3,
    "Nice to have": 2,
}

VALID_LEVELS = {
    "senior": "Senior",
    "mid": "Mid",
    "mid-level": "Mid",
    "intermediate": "Mid",
    "junior": "Junior",
    "entry": "Junior",
    "entry-level": "Junior",
    "internship": "Internship",
    "intern": "Internship",
}


def normalize_skill_text(name: str | None) -> str:
    """Normalize skill text for duplicate checks across case, whitespace, and punctuation separators."""
    if not name:
        return ""
    normalized = unicodedata.normalize("NFKC", str(name)).strip().lower()
    return re.sub(r"[\s._/-]+", "", normalized)


def _clean_display_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().split())
    return cleaned or None


def _normalize_level(value: str | None) -> str | None:
    if not value:
        return None
    key = str(value).strip().lower()
    return VALID_LEVELS.get(key)


def _normalize_importance(value: str | None) -> str:
    cleaned = str(value or "").strip().lower()
    if cleaned == "preferred":
        return "Preferred"
    if cleaned in {"nice to have", "nice_to_have", "optional", "bonus"}:
        return "Nice to have"
    return "Required"


def _extract_job_with_gemini(
    raw_text: str,
    existing_skill_names: list[str],
    existing_department_names: list[str],
) -> dict[str, Any]:
    skills_hint = ", ".join(existing_skill_names[:150]) if existing_skill_names else "None"
    departments_hint = (
        ", ".join(existing_department_names[:50]) if existing_department_names else "None"
    )

    prompt = (
        "Extract structured job posting fields from the provided job text.\n"
        "Rules:\n"
        "- Only extract details supported by the text; use null when a field is missing.\n"
        "- Keep 'description' clean, clear, and well-structured based on the posting.\n"
        "- Map 'level' strictly to one of: Senior, Mid, Junior, Internship (or null).\n"
        "- For 'experienceRequired', return the minimum years of experience as a number (e.g., 3 or 1.5), or null if unspecified.\n"
        "- For 'numOpenings', return an integer if explicitly stated, otherwise null.\n"
        "- For 'education', extract a concise degree/education requirement if stated, otherwise null.\n"
        "- For 'skills', return concise individual skill names (e.g., 'Python', 'React', 'PostgreSQL') "
        "and classify each importance as 'Required', 'Preferred', or 'Nice to have'.\n"
        f"- Prefer matching these existing skill names verbatim when equivalent: {skills_hint}\n"
        f"- Prefer matching one of these existing department names when applicable: {departments_hint}\n\n"
        f"Job posting text:\n{raw_text}"
    )

    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=StructuredJobExtraction,
        temperature=0.1,
    )

    response = gemini_client.models.generate_content(
        model=GEMINI_JOB_MODEL,
        contents=[prompt],
        config=config,
    )

    payload = json.loads(response.text)
    validated = StructuredJobExtraction.model_validate(payload)
    return validated.model_dump()


def parse_job_text_and_sync_skills(
    raw_text: str,
    created_by: int,
    db: Session,
) -> dict[str, Any]:
    cleaned_text = (raw_text or "").strip()
    if not cleaned_text:
        raise ValueError("Job text cannot be empty.")

    user_skills = (
        db.query(Skill)
        .filter(Skill.created_by == created_by)
        .all()
    )
    active_by_norm: dict[str, Skill] = {}
    deleted_by_norm: dict[str, Skill] = {}
    active_names: list[str] = []

    for skill in user_skills:
        norm = normalize_skill_text(skill.name)
        if not norm:
            continue
        if skill.deleted:
            deleted_by_norm.setdefault(norm, skill)
        else:
            active_by_norm.setdefault(norm, skill)
            active_names.append(skill.name)

    departments = (
        db.query(Department)
        .filter(
            Department.created_by == created_by,
            Department.deleted == False,
        )
        .all()
    )
    dept_by_norm: dict[str, Department] = {
        normalize_skill_text(dept.name): dept
        for dept in departments
        if normalize_skill_text(dept.name)
    }

    extracted = _extract_job_with_gemini(
        raw_text=cleaned_text,
        existing_skill_names=active_names,
        existing_department_names=[d.name for d in departments],
    )

    matched_department = None
    if extracted.get("departmentName"):
        matched_department = dept_by_norm.get(
            normalize_skill_text(extracted["departmentName"])
        )

    resolved_skills: list[dict[str, Any]] = []
    created_skill_names: list[str] = []
    skipped_skills: list[str] = []
    seen_skill_norms: set[str] = set()
    db_dirty = False

    try:
        for item in extracted.get("skills") or []:
            display_name = _clean_display_text(item.get("name"))
            if not display_name:
                continue

            norm = normalize_skill_text(display_name)
            if not norm or norm in seen_skill_norms:
                continue
            seen_skill_norms.add(norm)

            importance = _normalize_importance(item.get("importance"))
            weight = IMPORTANCE_WEIGHTS[importance]

            if norm in active_by_norm:
                skill_row = active_by_norm[norm]
                resolved_skills.append(
                    {
                        "id": skill_row.id,
                        "name": skill_row.name,
                        "importance": importance,
                        "weight": weight,
                        "created": False,
                    }
                )
                continue

            if norm in deleted_by_norm:
                skill_row = deleted_by_norm.pop(norm)
                skill_row.deleted = False
                skill_row.name = display_name
                active_by_norm[norm] = skill_row
                db_dirty = True
                created_skill_names.append(skill_row.name)
                resolved_skills.append(
                    {
                        "id": skill_row.id,
                        "name": skill_row.name,
                        "importance": importance,
                        "weight": weight,
                        "created": True,
                    }
                )
                continue

            existing_global = (
                db.query(Skill)
                .filter(func.lower(Skill.name) == display_name.lower())
                .first()
            )
            if existing_global is not None:
                if existing_global.created_by == created_by:
                    was_restored = False
                    if existing_global.deleted:
                        existing_global.deleted = False
                        db_dirty = True
                        was_restored = True
                        created_skill_names.append(existing_global.name)
                    active_by_norm[norm] = existing_global
                    resolved_skills.append(
                        {
                            "id": existing_global.id,
                            "name": existing_global.name,
                            "importance": importance,
                            "weight": weight,
                            "created": was_restored,
                        }
                    )
                else:
                    skipped_skills.append(display_name)
                continue

            new_skill = Skill(name=display_name, created_by=created_by)
            db.add(new_skill)
            db.flush()
            active_by_norm[norm] = new_skill
            db_dirty = True
            created_skill_names.append(new_skill.name)
            resolved_skills.append(
                {
                    "id": new_skill.id,
                    "name": new_skill.name,
                    "importance": importance,
                    "weight": weight,
                    "created": True,
                }
            )

        if db_dirty:
            db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    resolved_skills.sort(key=lambda s: s["weight"], reverse=True)

    raw_openings = extracted.get("numOpenings")
    num_openings = 1
    if raw_openings is not None:
        try:
            num_openings = max(1, min(100, int(raw_openings)))
        except (TypeError, ValueError):
            num_openings = 1

    raw_exp = extracted.get("experienceRequired")
    experience_required = 0.0
    if raw_exp is not None:
        try:
            experience_required = max(0.0, min(50.0, round(float(raw_exp), 1)))
        except (TypeError, ValueError):
            experience_required = 0.0

    return {
        "title": _clean_display_text(extracted.get("title")) or "",
        "description": (extracted.get("description") or "").strip(),
        "departmentId": matched_department.id if matched_department else None,
        "departmentName": (
            matched_department.name
            if matched_department
            else _clean_display_text(extracted.get("departmentName"))
        ),
        "location": _clean_display_text(extracted.get("location")) or "",
        "level": _normalize_level(extracted.get("level")) or "",
        "numOpenings": num_openings,
        "experienceRequired": experience_required,
        "education": _clean_display_text(extracted.get("education")) or "",
        "skills": resolved_skills,
        "createdSkills": created_skill_names,
        "skippedSkills": skipped_skills,
    }
