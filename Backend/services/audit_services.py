from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from models.AiAuditLog import AiAuditLog
from models.Applicant import Applicant
from models.Job import Job
from models.User import User


def sanitize_cv_for_audit(parsed_text: dict[str, Any] | None) -> dict[str, Any]:
    """Extract strictly job-relevant CV attributes for audit logging (omitting raw PII)."""
    source = parsed_text if isinstance(parsed_text, dict) else {}
    raw_work = source.get("work_experience")
    work_roles: list[dict[str, Any]] = []
    if isinstance(raw_work, list):
        for entry in raw_work:
            if not isinstance(entry, dict):
                continue
            work_roles.append(
                {
                    "job_title": entry.get("job_title"),
                    "start_date": entry.get("start_date"),
                    "end_date": entry.get("end_date"),
                    "responsibilities_count": len(entry.get("responsibilities") or [])
                    if isinstance(entry.get("responsibilities"), list)
                    else 0,
                }
            )

    return {
        "pii_redacted": True,
        "skills": list(source.get("skills") or [])
        if isinstance(source.get("skills"), list)
        else [],
        "education_count": len(source.get("education") or [])
        if isinstance(source.get("education"), list)
        else 0,
        "certifications_count": len(source.get("certifications") or [])
        if isinstance(source.get("certifications"), list)
        else 0,
        "projects_count": len(source.get("projects") or [])
        if isinstance(source.get("projects"), list)
        else 0,
        "languages": list(source.get("languages") or [])
        if isinstance(source.get("languages"), list)
        else [],
        "work_experience_roles": work_roles,
        "has_summary": bool(str(source.get("summary") or "").strip()),
    }


def resolve_user_display_name(db: Session, user_id: int | None) -> Optional[str]:
    if user_id is None:
        return None
    try:
        user = db.query(User).filter(User.id == user_id).first()
    except Exception:
        return f"User #{user_id}"
    if user is None:
        return f"User #{user_id}"
    username = (getattr(user, "username", None) or "").strip()
    email = (getattr(user, "email", None) or "").strip()
    return username or email or f"User #{user_id}"


def record_audit_log(
    db: Session,
    *,
    actor_type: str,
    action: str,
    event_category: str,
    entity_type: str,
    actor_id: Optional[int] = None,
    actor_name: Optional[str] = None,
    application_id: Optional[int] = None,
    applicant_id: Optional[int] = None,
    job_id: Optional[int] = None,
    conversation_id: Optional[int] = None,
    information_used: Optional[dict[str, Any]] = None,
    result_produced: Optional[dict[str, Any]] = None,
    score_before: Optional[float] = None,
    score_after: Optional[float] = None,
    status_before: Optional[str] = None,
    status_after: Optional[str] = None,
    ai_score: Optional[float] = None,
    ai_status: Optional[str] = None,
    is_human_override: bool = False,
    reason: Optional[str] = None,
    source: str = "backend_api",
    model_name: Optional[str] = None,
    workflow_execution_id: Optional[str] = None,
    created_by: Optional[int] = None,
    commit: bool = False,
) -> AiAuditLog:
    """Create and stage (or commit) an AiAuditLog entry capturing Who, What, When, Info, Result, Why."""
    entry = AiAuditLog(
        actor_type=actor_type,
        actor_id=actor_id,
        actor_name=actor_name,
        action=action,
        event_category=event_category,
        entity_type=entity_type,
        application_id=application_id,
        applicant_id=applicant_id,
        job_id=job_id,
        conversation_id=conversation_id,
        information_used=information_used,
        result_produced=result_produced,
        score_before=score_before,
        score_after=score_after,
        status_before=status_before,
        status_after=status_after,
        ai_score=ai_score,
        ai_status=ai_status,
        is_human_override=bool(is_human_override),
        reason=reason,
        source=source,
        model_name=model_name,
        workflow_execution_id=workflow_execution_id,
        created_by=created_by,
        created_at=datetime.now(timezone.utc),
        deleted=False,
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)
    return entry


def _serialize_audit_row(
    log: AiAuditLog,
    *,
    job_title: Optional[str] = None,
    applicant_name: Optional[str] = None,
) -> dict[str, Any]:
    return {
        "id": log.id,
        "who": {
            "actor_type": log.actor_type,
            "actor_id": log.actor_id,
            "actor_name": log.actor_name
            or ("AI Screening Agent" if log.actor_type == "ai" else f"User #{log.actor_id}" if log.actor_id else "System"),
        },
        "what": {
            "action": log.action,
            "event_category": log.event_category,
            "entity_type": log.entity_type,
            "application_id": log.application_id,
            "applicant_id": log.applicant_id,
            "applicant_name": applicant_name,
            "job_id": log.job_id,
            "job_title": job_title,
            "conversation_id": log.conversation_id,
            "source": log.source,
            "model_name": log.model_name,
            "workflow_execution_id": log.workflow_execution_id,
        },
        "when": log.created_at,
        "information_used": log.information_used,
        "result_produced": log.result_produced,
        "score_before": log.score_before,
        "score_after": log.score_after,
        "status_before": log.status_before,
        "status_after": log.status_after,
        "ai_score": log.ai_score,
        "ai_status": log.ai_status,
        "is_human_override": bool(log.is_human_override),
        "why": log.reason,
    }


def list_audit_logs(
    db: Session,
    *,
    created_by: int,
    skip: int = 0,
    limit: int = 25,
    actor_type: Optional[str] = None,
    event_category: Optional[str] = None,
    action: Optional[str] = None,
    application_id: Optional[int] = None,
    job_id: Optional[int] = None,
    only_overrides: bool = False,
    search: Optional[str] = None,
) -> dict[str, Any]:
    """Query AI & human accountability audit logs with filters for Who, What, When, Info, Result, and Why."""
    base_filters = [
        AiAuditLog.deleted == False,
        AiAuditLog.created_by == created_by,
    ]

    # Summary counts across all logs for this user (before narrow view filters)
    all_user_logs = db.query(
        AiAuditLog.event_category,
        AiAuditLog.is_human_override,
    ).filter(*base_filters).all()

    summary = {
        "total": len(all_user_logs),
        "ai_outputs": sum(1 for cat, _ in all_user_logs if cat == "ai_output"),
        "human_interventions": sum(
            1 for cat, _ in all_user_logs if cat == "human_intervention"
        ),
        "human_overrides": sum(1 for _, ov in all_user_logs if bool(ov)),
        "safety_blocks": sum(
            1 for cat, _ in all_user_logs if cat == "safety_guardrail"
        ),
        "application_lifecycle": sum(
            1 for cat, _ in all_user_logs if cat == "application_lifecycle"
        ),
    }

    query = (
        db.query(
            AiAuditLog,
            Job.title.label("job_title"),
            Applicant.firstName.label("first_name"),
            Applicant.lastName.label("last_name"),
        )
        .outerjoin(Job, AiAuditLog.job_id == Job.id)
        .outerjoin(Applicant, AiAuditLog.applicant_id == Applicant.id)
        .filter(*base_filters)
    )

    if actor_type and actor_type.strip():
        query = query.filter(
            func.lower(AiAuditLog.actor_type) == actor_type.strip().lower()
        )
    if event_category and event_category.strip():
        query = query.filter(
            func.lower(AiAuditLog.event_category) == event_category.strip().lower()
        )
    if action and action.strip():
        query = query.filter(func.lower(AiAuditLog.action) == action.strip().lower())
    if application_id is not None:
        query = query.filter(AiAuditLog.application_id == application_id)
    if job_id is not None:
        query = query.filter(AiAuditLog.job_id == job_id)
    if only_overrides:
        query = query.filter(AiAuditLog.is_human_override == True)

    cleaned_search = (search or "").strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        query = query.filter(
            or_(
                AiAuditLog.actor_name.ilike(pattern),
                AiAuditLog.action.ilike(pattern),
                AiAuditLog.reason.ilike(pattern),
                AiAuditLog.source.ilike(pattern),
                Job.title.ilike(pattern),
                Applicant.firstName.ilike(pattern),
                Applicant.lastName.ilike(pattern),
            )
        )

    total = query.count()
    rows = (
        query.order_by(AiAuditLog.created_at.desc(), AiAuditLog.id.desc())
        .offset(skip)
        .limit(limit + 1)
        .all()
    )

    has_more = len(rows) > limit
    rows = rows[:limit]

    items = []
    for log, job_title, first_name, last_name in rows:
        full_name = " ".join(
            part for part in [first_name, last_name] if part
        ).strip() or None
        items.append(
            _serialize_audit_row(
                log,
                job_title=job_title,
                applicant_name=full_name,
            )
        )

    return {
        "items": items,
        "summary": summary,
        "has_more": has_more,
        "next_skip": skip + len(items),
        "total": total,
    }


def get_application_audit_trail(
    db: Session,
    *,
    application_id: int,
    created_by: int,
) -> dict[str, Any]:
    """Return chronological audit trail for a single application."""
    rows = (
        db.query(
            AiAuditLog,
            Job.title.label("job_title"),
            Applicant.firstName.label("first_name"),
            Applicant.lastName.label("last_name"),
        )
        .outerjoin(Job, AiAuditLog.job_id == Job.id)
        .outerjoin(Applicant, AiAuditLog.applicant_id == Applicant.id)
        .filter(
            AiAuditLog.deleted == False,
            AiAuditLog.created_by == created_by,
            AiAuditLog.application_id == application_id,
        )
        .order_by(AiAuditLog.created_at.desc(), AiAuditLog.id.desc())
        .all()
    )

    items = []
    for log, job_title, first_name, last_name in rows:
        full_name = " ".join(
            part for part in [first_name, last_name] if part
        ).strip() or None
        items.append(
            _serialize_audit_row(
                log,
                job_title=job_title,
                applicant_name=full_name,
            )
        )

    return {
        "application_id": application_id,
        "items": items,
        "total": len(items),
    }
