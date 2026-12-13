from sqlalchemy.orm import Session
from fastapi import Depends
from core.database import get_db
from models.Job import Job
from models.Department import Department
from models.Job_Skill import Job_Skill
from sqlalchemy.exc import SQLAlchemyError
from models.Skill import Skill
from sqlalchemy import func
from schemas.job_skill_schema import SkillJobSchema
from datetime import datetime, timedelta, timezone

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
        prev_month_start = (month_start - timedelta(days=1)).replace(day=1)

        total_current_month = (
            db.query(func.count(Job.id))
            .filter(*base_filter, Job.created_at >= month_start)
            .scalar()
            or 0
        )
        total_prev_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                Job.created_at >= prev_month_start,
                Job.created_at < month_start
            )
            .scalar()
            or 0
        )

        active_current_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "ACTIVE",
                Job.created_at >= month_start
            )
            .scalar()
            or 0
        )
        active_prev_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "ACTIVE",
                Job.created_at >= prev_month_start,
                Job.created_at < month_start
            )
            .scalar()
            or 0
        )

        closed_current_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "CLOSED",
                Job.created_at >= month_start
            )
            .scalar()
            or 0
        )
        closed_prev_month = (
            db.query(func.count(Job.id))
            .filter(
                *base_filter,
                func.upper(Job.status) == "CLOSED",
                Job.created_at >= prev_month_start,
                Job.created_at < month_start
            )
            .scalar()
            or 0
        )

        return {
            "totalJobs": total_jobs,
            "activeJobs": active_jobs,
            "closedJobs": closed_jobs,
            "totalJobsChange": _calculate_monthly_change(total_current_month, total_prev_month),
            "activeJobsChange": _calculate_monthly_change(active_current_month, active_prev_month),
            "closedJobsChange": _calculate_monthly_change(closed_current_month, closed_prev_month),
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



def get_jobs(db: Session,created_by:int, page: int = 1, page_size: int = 25):

    total_jobs = (db
        .query(func.count(Job.id))
        .filter(Job.created_by == created_by , Job.deleted==False)
        .scalar()
    )

    skip = (page - 1) * page_size

    jobs = (
        db.query(Job, Department.name)
        .join(Department, Job.departmentId == Department.id)
        .filter(
            Job.created_by == created_by , Department.created_by == created_by,
            Job.deleted == False ,Department.deleted == False
        )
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
                "departmentId": job.departmentId,
                "department": department_name,
                "status": job.status,
            }
            for job, department_name in jobs
        ],
        "totalJobs": total_jobs,
        "currentPage": page,
        "pageSize": page_size,
        "totalPages": (total_jobs + page_size - 1) // page_size
    }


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


