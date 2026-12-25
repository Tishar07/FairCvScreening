from sqlalchemy.orm import Session
from fastapi import Depends
from core.database import get_db
from models.Job import Job
from models.Department import Department
from models.Job_Skill import Job_Skill
from models.Application import Application
from models.Applicant import Applicant
from sqlalchemy.exc import SQLAlchemyError
from models.Skill import Skill
from sqlalchemy import String, cast, func, or_
from schemas.job_skill_schema import SkillJobSchema
from datetime import datetime, timezone

def _calculate_monthly_change(current_count: int, previous_count: int) -> str:
    if previous_count == 0:
        pct = 100.0 if current_count > 0 else 0.0
    else:
        pct = ((current_count - previous_count) / previous_count) * 100.0
    return f"{round(pct, 1)}%"


def get_job_stats(created_by: int, db: Session):
    try:
        base_filter = (
            Job.created_by == created_by,
            Job.deleted == False
        )

        total_jobs = db.query(func.count(Job.id)).filter(*base_filter).scalar() or 0

        active_jobs = (
            db.query(func.count(Job.id))
            .filter(*base_filter, func.upper(Job.status) == "ACTIVE")
            .scalar()
            or 0
        )

        closed_jobs = (
            db.query(func.count(Job.id))
            .filter(*base_filter, func.upper(Job.status) == "CLOSED")
            .scalar()
            or 0
        )

        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        total_prev_month = (
            db.query(func.count(Job.id))
            .filter(*base_filter, Job.created_at < month_start)
            .scalar()
            or 0
        )

        active_prev_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "ACTIVE",
                Job.created_at < month_start
            )
            .scalar()
            or 0
        )

        closed_prev_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "CLOSED",
                Job.created_at < month_start
            )
            .scalar()
            or 0
        )

        return {
            "totalJobs": total_jobs,
            "activeJobs": active_jobs,
            "closedJobs": closed_jobs,
            "totalJobsChange": _calculate_monthly_change(total_jobs, total_prev_month),
            "activeJobsChange": _calculate_monthly_change(active_jobs, active_prev_month),
            "closedJobsChange": _calculate_monthly_change(closed_jobs, closed_prev_month),
        }

    except SQLAlchemyError:
        raise


def get_job_skills(created_by: int, db: Session):
    try:
        skills = (
            db.query(
                Skill.name,
                Skill.id
            )
            .filter(
                Skill.created_by == created_by,
                Skill.deleted == False
            )
            .all()
        )

        return [
            {
                "skillId": skill.id,
                "name": skill.name
            }
            for skill in skills
        ]

    except SQLAlchemyError:
        db.rollback()
        raise
    

def get_job_all(db: Session,created_by:int):
    jobs = db.query(Job).filter(Job.created_by == created_by).all()
    return jobs



def get_jobs(
    db: Session,
    created_by: int,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
):
    filters = [
        Job.created_by == created_by,
        Department.created_by == created_by,
        Job.deleted == False,
        Department.deleted == False,
    ]

    cleaned_search = (search or "").strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        filters.append(
            or_(
                Job.title.ilike(pattern),
                Job.level.ilike(pattern),
                Job.location.ilike(pattern),
                Job.status.ilike(pattern),
                Job.description.ilike(pattern),
                Department.name.ilike(pattern),
                cast(Job.experienceRequired, String).ilike(pattern),
                cast(Job.numOpenings, String).ilike(pattern),
            )
        )

    total_jobs = (
        db.query(func.count(Job.id))
        .join(Department, Job.departmentId == Department.id)
        .filter(*filters)
        .scalar()
        or 0
    )

    skip = (page - 1) * page_size

    jobs = (
        db.query(Job, Department.name)
        .join(Department, Job.departmentId == Department.id)
        .filter(*filters)
        .order_by(Job.id.desc())
        .offset(skip)
        .limit(page_size)
        .all()
    )

    return {
        "jobs": [
            {
                "id": job.id,
                "title": job.title,
                "description": job.description,
                "location": job.location,
                "level": job.level,
                "numOpenings": job.numOpenings,
                "experienceRequired": job.experienceRequired,
                "education": job.education,
                "departmentId": job.departmentId,
                "department": department_name,
                "status": job.status,
                "createdAt": job.created_at.isoformat() if job.created_at else None,
            }
            for job, department_name in jobs
        ],
        "totalJobs": total_jobs,
        "currentPage": page,
        "pageSize": page_size,
        "totalPages": (total_jobs + page_size - 1) // page_size
    }


def _normalize_education(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def create_job(
    title: str,
    description: str,
    location: str,
    level: str,
    numOpenings: int,
    experienceRequired: float,
    departmentId: int,
    status: str,
    created_by: int,
    skillsId: list[SkillJobSchema],
    education: str | None = None,
    db: Session = Depends(get_db)
):
    try:
        newJob = Job(
            title=title,
            description=description,
            location=location,
            level=level,
            numOpenings=numOpenings,
            experienceRequired=experienceRequired,
            education=_normalize_education(education),
            departmentId=departmentId,
            status=status,
            created_by=created_by
        )

        db.add(newJob)
        db.flush()  

        SkillJobList = []

        for skill in skillsId:
            SkillJob = Job_Skill(
                skill_id=skill.id,
                job_id=newJob.id,
                Weight=skill.weight,
                importance=skill.importance,
                created_by=created_by
            )

            SkillJobList.append(SkillJob)

        db.add_all(SkillJobList)

        db.commit()

        db.refresh(newJob)

        return newJob

    except SQLAlchemyError:
        db.rollback()
        raise


def _normalize_application_status(value: str | None) -> str:
    cleaned = str(value or "").strip()
    lowered = cleaned.lower()
    if lowered == "pending":
        return "Pending"
    if lowered == "shortlisted":
        return "Shortlisted"
    if lowered == "rejected":
        return "Rejected"
    return cleaned or "Pending"


def _build_monthly_applications(month_counts: dict[tuple[int, int], int]) -> list[dict]:
    if not month_counts:
        return []

    start_year, start_month = min(month_counts.keys())
    end_year, end_month = max(month_counts.keys())

    # Guard against unexpectedly wide date ranges.
    total_months = (end_year - start_year) * 12 + (end_month - start_month) + 1
    if total_months > 120:
        return [
            {
                "month": f"{year:04d}-{month:02d}",
                "label": datetime(year, month, 1).strftime("%b %Y"),
                "count": count,
            }
            for (year, month), count in sorted(month_counts.items())
        ]

    timeline = []
    year, month = start_year, start_month
    while (year, month) <= (end_year, end_month):
        timeline.append(
            {
                "month": f"{year:04d}-{month:02d}",
                "label": datetime(year, month, 1).strftime("%b %Y"),
                "count": month_counts.get((year, month), 0),
            }
        )
        month += 1
        if month > 12:
            month = 1
            year += 1

    return timeline


def get_job_applications(job_id: int, created_by: int, db: Session):
    try:
        job = (
            db.query(Job)
            .filter(
                Job.id == job_id,
                Job.created_by == created_by,
                Job.deleted == False
            )
            .first()
        )
        if job is None:
            return None

        rows = (
            db.query(Application, Applicant)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .filter(
                Application.job_id == job_id,
                Application.deleted == False,
                Applicant.deleted == False
            )
            .order_by(Application.created_at.desc())
            .all()
        )

        pending_count = 0
        shortlisted_count = 0
        rejected_count = 0
        month_counts: dict[tuple[int, int], int] = {}
        applications = []

        for application, applicant in rows:
            normalized_status = _normalize_application_status(application.status)
            if normalized_status == "Pending":
                pending_count += 1
            elif normalized_status == "Shortlisted":
                shortlisted_count += 1
            elif normalized_status == "Rejected":
                rejected_count += 1

            created_at = getattr(application, "created_at", None)
            if isinstance(created_at, datetime):
                key = (created_at.year, created_at.month)
                month_counts[key] = month_counts.get(key, 0) + 1

            applications.append(
                {
                    "id": application.id,
                    "applicant_id": application.applicant_id,
                    "job_id": application.job_id,
                    "cv_id": application.cv_id,
                    "firstName": applicant.firstName,
                    "lastName": applicant.lastName,
                    "email": applicant.email,
                    "phone": applicant.phone,
                    "score": application.score,
                    "status": normalized_status,
                    "created_at": (
                        created_at.isoformat()
                        if isinstance(created_at, datetime)
                        else created_at
                    ),
                }
            )

        return {
            "jobId": job.id,
            "jobTitle": job.title,
            "applications": applications,
            "stats": {
                "total": len(applications),
                "pending": pending_count,
                "shortlisted": shortlisted_count,
                "rejected": rejected_count,
                "monthlyApplications": _build_monthly_applications(month_counts),
            },
        }
    except SQLAlchemyError:
        raise


def get_jobDetails(JobId: int, created_by: int, db: Session = Depends(get_db)):
    try:
        JobDetails = (
            db.query(
                Job.id,
                Job.description,
                Job.title,
                Job.level,
                Job.numOpenings,
                Job.status,
                Job.experienceRequired,
                Job.education,
                Job.departmentId,
                Job.location
            )
            .filter(
                Job.id == JobId,
                Job.created_by == created_by,
                Job.deleted == False
            )
            .first()
        )
        JobSkills = (
            db.query(
                Skill.id.label("skill_id"),
                Skill.name.label("skill_name"),
                Job_Skill.Weight,
                Job_Skill.importance
            )
            .join(Job_Skill, Job_Skill.skill_id == Skill.id)
            .filter(
                Job_Skill.job_id == JobId,
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False
            )
            .all()
        )


        if not JobDetails:
            return None

        result = {
            "id": JobDetails.id,
            "description": JobDetails.description,
            "title": JobDetails.title,
            "level": JobDetails.level,
            "numOpenings": JobDetails.numOpenings,
            "status": JobDetails.status,
            "experienceRequired": JobDetails.experienceRequired,
            "education": JobDetails.education,
            "departmentId": JobDetails.departmentId,
            "location": JobDetails.location,
            "skills": [
                {
					"importance": skill.importance,
                    "skill_id": skill.skill_id,
                    "name": skill.skill_name,
                    "weight": skill.Weight
                    
                }
                for skill in JobSkills
            ]
        }
        return result
    except SQLAlchemyError:
        raise

def update_job(
    job_id: int,
    title: str,
    description: str,
    location: str,
    level: str,
    numOpenings: int,
    experienceRequired: float,
    departmentId: int,
    status: str,
    skillsId: list[SkillJobSchema],
    created_by: int,
    education: str | None = None,
    db: Session = Depends(get_db)
):
    try:
        job = db.query(Job).filter(
            Job.id == job_id,
            Job.created_by == created_by,
            Job.deleted == False
        ).first()

        if job is None:
            return None

        job.title = title
        job.description = description
        job.location = location
        job.level = level
        job.numOpenings = numOpenings
        job.experienceRequired = experienceRequired
        job.education = _normalize_education(education)
        job.departmentId = departmentId
        job.status = status

        db.query(Job_Skill).filter(
            Job_Skill.job_id == job_id
        ).delete(synchronize_session=False)

        # Create new Job_Skill records
        skill_job_list = [
            Job_Skill(
                skill_id=skill.id,
                job_id=job_id,
                Weight=skill.weight,
                importance=skill.importance,
                created_by=created_by
            )
            for skill in skillsId
        ]

        db.add_all(skill_job_list)
        db.commit()
        db.refresh(job)
        
        return job

    except SQLAlchemyError:
        db.rollback()
        raise

def delete_job(JobId:int,created_by:int, db:Session = Depends(get_db)):
    try:
        job = db.query(Job).filter(
            Job.id == JobId,
            Job.created_by == created_by,
            Job.deleted == False
        ).first()

        if not job:
            return None      
        
        jobsSkills = (db
            .query(Job_Skill)
            .filter(
                Job_Skill.job_id == JobId,
                Job_Skill.created_by == created_by,
                Job_Skill.deleted == False
            )
            .all()
        )

        for jb in jobsSkills:
            jb.deleted =True
        
        job.deleted = True

        db.commit()
        return {"message":"Job deleted"}
    
    except SQLAlchemyError:
        db.rollback()
        raise


