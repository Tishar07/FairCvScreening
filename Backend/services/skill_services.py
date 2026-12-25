from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, and_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from models.Job import Job
from models.Job_Skill import Job_Skill
from models.Skill import Skill


def _calculate_monthly_change(current_count: int, previous_count: int) -> str:
    if previous_count == 0:
        pct = 100.0 if current_count > 0 else 0.0
    else:
        pct = ((current_count - previous_count) / previous_count) * 100.0
    return f"{round(pct, 1)}%"


def get_skill_stats(created_by: int, db: Session):
    try:
        base_filter = (
            Skill.created_by == created_by,
            Skill.deleted == False,
        )

        total_skills = db.query(func.count(Skill.id)).filter(*base_filter).scalar() or 0

        used_skills_subquery = (
            db.query(Job_Skill.skill_id)
            .join(Job, Job.id == Job_Skill.job_id)
            .filter(
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .distinct()
        )

        used_skills = (
            db.query(func.count(Skill.id))
            .filter(*base_filter, Skill.id.in_(used_skills_subquery))
            .scalar()
            or 0
        )

        unused_skills = max(0, total_skills - used_skills)

        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        prev_month_start = (month_start - timedelta(days=1)).replace(day=1)

        total_current_month = (
            db.query(func.count(Skill.id))
            .filter(*base_filter, Skill.created_at >= month_start)
            .scalar()
            or 0
        )
        total_prev_month = (
            db.query(func.count(Skill.id))
            .filter(
                *base_filter,
                Skill.created_at >= prev_month_start,
                Skill.created_at < month_start,
            )
            .scalar()
            or 0
        )

        used_current_month = (
            db.query(func.count(Skill.id))
            .filter(
                *base_filter,
                Skill.id.in_(used_skills_subquery),
                Skill.created_at >= month_start,
            )
            .scalar()
            or 0
        )
        used_prev_month = (
            db.query(func.count(Skill.id))
            .filter(
                *base_filter,
                Skill.id.in_(used_skills_subquery),
                Skill.created_at >= prev_month_start,
                Skill.created_at < month_start,
            )
            .scalar()
            or 0
        )

        unused_current_month = (
            db.query(func.count(Skill.id))
            .filter(
                *base_filter,
                ~Skill.id.in_(used_skills_subquery),
                Skill.created_at >= month_start,
            )
            .scalar()
            or 0
        )
        unused_prev_month = (
            db.query(func.count(Skill.id))
            .filter(
                *base_filter,
                ~Skill.id.in_(used_skills_subquery),
                Skill.created_at >= prev_month_start,
                Skill.created_at < month_start,
            )
            .scalar()
            or 0
        )

        return {
            "totalSkills": total_skills,
            "usedSkills": used_skills,
            "unusedSkills": unused_skills,
            "totalSkillsChange": _calculate_monthly_change(total_current_month, total_prev_month),
            "usedSkillsChange": _calculate_monthly_change(used_current_month, used_prev_month),
            "unusedSkillsChange": _calculate_monthly_change(unused_current_month, unused_prev_month),
        }

    except SQLAlchemyError:
        raise


def get_all_skills(created_by: int, db: Session):
    try:
        skills = (
            db.query(Skill.id, Skill.name)
            .filter(Skill.created_by == created_by, Skill.deleted == False)
            .order_by(Skill.name.asc())
            .all()
        )
        return [{"id": s.id, "name": s.name} for s in skills]
    except SQLAlchemyError:
        db.rollback()
        raise


def get_skills(
    db: Session,
    created_by: int,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
):
    try:
        filters = [Skill.created_by == created_by, Skill.deleted == False]
        cleaned_search = (search or "").strip()
        if cleaned_search:
            filters.append(Skill.name.ilike(f"%{cleaned_search}%"))

        total_skills = (
            db.query(func.count(Skill.id))
            .filter(*filters)
            .scalar()
            or 0
        )

        skip = (page - 1) * page_size

        active_job_counts = (
            db.query(
                Job_Skill.skill_id.label("skill_id"),
                func.count(func.distinct(Job.id)).label("jobs_count"),
            )
            .join(Job, Job.id == Job_Skill.job_id)
            .filter(
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .group_by(Job_Skill.skill_id)
            .subquery()
        )

        rows = (
            db.query(
                Skill,
                func.coalesce(active_job_counts.c.jobs_count, 0).label("jobs_count"),
            )
            .outerjoin(active_job_counts, active_job_counts.c.skill_id == Skill.id)
            .filter(*filters)
            .order_by(Skill.id.desc())
            .offset(skip)
            .limit(page_size)
            .all()
        )

        return {
            "skills": [
                {
                    "id": skill.id,
                    "name": skill.name,
                    "jobsCount": int(jobs_count or 0),
                    "createdAt": skill.created_at.isoformat() if skill.created_at else None,
                }
                for skill, jobs_count in rows
            ],
            "totalSkills": total_skills,
            "currentPage": page,
            "pageSize": page_size,
            "totalPages": (total_skills + page_size - 1) // page_size,
        }

    except SQLAlchemyError:
        raise


def create_skill(name: str, created_by: int, db: Session):
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Skill name is required",
        )

    try:
        existing = (
            db.query(Skill)
            .filter(func.lower(Skill.name) == cleaned_name.lower())
            .first()
        )

        if existing:
            if not existing.deleted:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Skill already exists",
                )
            if existing.created_by == created_by:
                existing.deleted = False
                existing.name = cleaned_name
                db.commit()
                db.refresh(existing)
                return existing
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Skill name is already reserved",
            )

        new_skill = Skill(name=cleaned_name, created_by=created_by)
        db.add(new_skill)
        db.commit()
        db.refresh(new_skill)
        return new_skill

    except SQLAlchemyError:
        db.rollback()
        raise


def get_skillDetails(skill_id: int, created_by: int, db: Session):
    try:
        skill = (
            db.query(Skill)
            .filter(
                Skill.id == skill_id,
                Skill.created_by == created_by,
                Skill.deleted == False,
            )
            .first()
        )
        if not skill:
            return None

        linked_jobs = (
            db.query(
                Job.id,
                Job.title,
                Job.status,
                Job_Skill.importance,
                Job_Skill.Weight,
            )
            .join(Job_Skill, and_(Job_Skill.job_id == Job.id, Job_Skill.skill_id == skill_id))
            .filter(
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .all()
        )

        return {
            "id": skill.id,
            "name": skill.name,
            "createdAt": skill.created_at.isoformat() if skill.created_at else None,
            "jobsCount": len(linked_jobs),
            "jobs": [
                {
                    "id": job.id,
                    "title": job.title,
                    "status": job.status,
                    "importance": job.importance,
                    "weight": job.Weight,
                }
                for job in linked_jobs
            ],
        }

    except SQLAlchemyError:
        raise


def update_skill(skill_id: int, name: str, created_by: int, db: Session):
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Skill name is required",
        )

    try:
        skill = (
            db.query(Skill)
            .filter(
                Skill.id == skill_id,
                Skill.created_by == created_by,
                Skill.deleted == False,
            )
            .first()
        )
        if skill is None:
            return None

        conflict = (
            db.query(Skill)
            .filter(
                func.lower(Skill.name) == cleaned_name.lower(),
                Skill.id != skill_id,
            )
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Skill with this name already exists",
            )

        skill.name = cleaned_name
        db.commit()
        db.refresh(skill)
        return skill

    except SQLAlchemyError:
        db.rollback()
        raise


def delete_skill(skill_id: int, created_by: int, db: Session):
    try:
        skill = (
            db.query(Skill)
            .filter(
                Skill.id == skill_id,
                Skill.created_by == created_by,
                Skill.deleted == False,
            )
            .first()
        )
        if not skill:
            return None

        active_job_links = (
            db.query(func.count(Job_Skill.job_id))
            .join(Job, Job.id == Job_Skill.job_id)
            .filter(
                Job_Skill.skill_id == skill_id,
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .scalar()
            or 0
        )

        if active_job_links > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete skill while it is assigned to existing jobs",
            )

        leftover_links = (
            db.query(Job_Skill)
            .filter(
                Job_Skill.skill_id == skill_id,
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False,
            )
            .all()
        )
        for link in leftover_links:
            link.deleted = True

        skill.deleted = True
        db.commit()
        return {"message": "Skill deleted"}

    except SQLAlchemyError:
        db.rollback()
        raise
