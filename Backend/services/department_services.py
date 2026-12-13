from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, status
from sqlalchemy import case, func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from core.database import get_db
from models.Department import Department
from models.Job import Job


def _calculate_monthly_change(current_count: int, previous_count: int) -> str:
    if previous_count == 0:
        pct = 100.0 if current_count > 0 else 0.0
    else:
        pct = ((current_count - previous_count) / previous_count) * 100.0
    return f"{round(pct, 1)}%"


def getAll_department(created_by: int, db: Session = Depends(get_db)):
    try:
        departments = (
            db.query(Department)
            .filter(
                Department.created_by == created_by,
                Department.deleted == False,
            )
            .order_by(Department.name.asc())
            .all()
        )
        return departments
    except SQLAlchemyError:
        db.rollback()
        raise


def get_department_stats(created_by: int, db: Session):
    try:
        base_filter = (
            Department.created_by == created_by,
            Department.deleted == False,
        )

        total_departments = (
            db.query(func.count(Department.id)).filter(*base_filter).scalar() or 0
        )

        active_dept_subquery = (
            db.query(Job.departmentId)
            .filter(
                Job.created_by == created_by,
                Job.deleted == False,
                func.upper(Job.status) == "ACTIVE",
            )
            .distinct()
        )

        used_dept_subquery = (
            db.query(Job.departmentId)
            .filter(
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .distinct()
        )

        active_departments = (
            db.query(func.count(Department.id))
            .filter(*base_filter, Department.id.in_(active_dept_subquery))
            .scalar()
            or 0
        )

        unused_departments = (
            db.query(func.count(Department.id))
            .filter(*base_filter, ~Department.id.in_(used_dept_subquery))
            .scalar()
            or 0
        )

        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        prev_month_start = (month_start - timedelta(days=1)).replace(day=1)

        total_current_month = (
            db.query(func.count(Department.id))
            .filter(*base_filter, Department.created_at >= month_start)
            .scalar()
            or 0
        )
        total_prev_month = (
            db.query(func.count(Department.id))
            .filter(
                *base_filter,
                Department.created_at >= prev_month_start,
                Department.created_at < month_start,
            )
            .scalar()
            or 0
        )

        active_current_month = (
            db.query(func.count(Department.id))
            .filter(
                *base_filter,
                Department.id.in_(active_dept_subquery),
                Department.created_at >= month_start,
            )
            .scalar()
            or 0
        )
        active_prev_month = (
            db.query(func.count(Department.id))
            .filter(
                *base_filter,
                Department.id.in_(active_dept_subquery),
                Department.created_at >= prev_month_start,
                Department.created_at < month_start,
            )
            .scalar()
            or 0
        )

        unused_current_month = (
            db.query(func.count(Department.id))
            .filter(
                *base_filter,
                ~Department.id.in_(used_dept_subquery),
                Department.created_at >= month_start,
            )
            .scalar()
            or 0
        )
        unused_prev_month = (
            db.query(func.count(Department.id))
            .filter(
                *base_filter,
                ~Department.id.in_(used_dept_subquery),
                Department.created_at >= prev_month_start,
                Department.created_at < month_start,
            )
            .scalar()
            or 0
        )

        return {
            "totalDepartments": total_departments,
            "activeDepartments": active_departments,
            "unusedDepartments": unused_departments,
            "totalDepartmentsChange": _calculate_monthly_change(total_current_month, total_prev_month),
            "activeDepartmentsChange": _calculate_monthly_change(active_current_month, active_prev_month),
            "unusedDepartmentsChange": _calculate_monthly_change(unused_current_month, unused_prev_month),
        }

    except SQLAlchemyError:
        raise


def get_departments(db: Session, created_by: int, page: int = 1, page_size: int = 25):
    try:
        total_departments = (
            db.query(func.count(Department.id))
            .filter(Department.created_by == created_by, Department.deleted == False)
            .scalar()
            or 0
        )

        skip = (page - 1) * page_size

        job_counts = (
            db.query(
                Job.departmentId.label("department_id"),
                func.count(Job.id).label("jobs_count"),
                func.sum(
                    case((func.upper(Job.status) == "ACTIVE", 1), else_=0)
                ).label("active_jobs_count"),
            )
            .filter(Job.created_by == created_by, Job.deleted == False)
            .group_by(Job.departmentId)
            .subquery()
        )

        rows = (
            db.query(
                Department,
                func.coalesce(job_counts.c.jobs_count, 0).label("jobs_count"),
                func.coalesce(job_counts.c.active_jobs_count, 0).label("active_jobs_count"),
            )
            .outerjoin(job_counts, job_counts.c.department_id == Department.id)
            .filter(Department.created_by == created_by, Department.deleted == False)
            .order_by(Department.id.desc())
            .offset(skip)
            .limit(page_size)
            .all()
        )

        return {
            "departments": [
                {
                    "id": dept.id,
                    "name": dept.name,
                    "jobsCount": int(jobs_count or 0),
                    "activeJobsCount": int(active_jobs_count or 0),
                    "createdAt": dept.created_at.isoformat() if dept.created_at else None,
                }
                for dept, jobs_count, active_jobs_count in rows
            ],
            "totalDepartments": total_departments,
            "currentPage": page,
            "pageSize": page_size,
            "totalPages": (total_departments + page_size - 1) // page_size,
        }

    except SQLAlchemyError:
        raise


def create_department(name: str, created_by: int, db: Session):
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department name is required",
        )

    try:
        existing = (
            db.query(Department)
            .filter(
                Department.created_by == created_by,
                Department.deleted == False,
                func.lower(Department.name) == cleaned_name.lower(),
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Department already exists",
            )

        new_department = Department(name=cleaned_name, created_by=created_by)
        db.add(new_department)
        db.commit()
        db.refresh(new_department)
        return new_department

    except SQLAlchemyError:
        db.rollback()
        raise


def get_departmentDetails(department_id: int, created_by: int, db: Session):
    try:
        department = (
            db.query(Department)
            .filter(
                Department.id == department_id,
                Department.created_by == created_by,
                Department.deleted == False,
            )
            .first()
        )
        if not department:
            return None

        linked_jobs = (
            db.query(Job.id, Job.title, Job.status, Job.numOpenings)
            .filter(
                Job.departmentId == department_id,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .all()
        )

        return {
            "id": department.id,
            "name": department.name,
            "createdAt": department.created_at.isoformat() if department.created_at else None,
            "jobsCount": len(linked_jobs),
            "activeJobsCount": sum(
                1 for job in linked_jobs if (job.status or "").upper() == "ACTIVE"
            ),
            "jobs": [
                {
                    "id": job.id,
                    "title": job.title,
                    "status": job.status,
                    "numOpenings": job.numOpenings,
                }
                for job in linked_jobs
            ],
        }

    except SQLAlchemyError:
        raise


def update_department(department_id: int, name: str, created_by: int, db: Session):
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department name is required",
        )

    try:
        department = (
            db.query(Department)
            .filter(
                Department.id == department_id,
                Department.created_by == created_by,
                Department.deleted == False,
            )
            .first()
        )
        if department is None:
            return None

        conflict = (
            db.query(Department)
            .filter(
                Department.created_by == created_by,
                Department.deleted == False,
                func.lower(Department.name) == cleaned_name.lower(),
                Department.id != department_id,
            )
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Department with this name already exists",
            )

        department.name = cleaned_name
        db.commit()
        db.refresh(department)
        return department

    except SQLAlchemyError:
        db.rollback()
        raise


def delete_department(department_id: int, created_by: int, db: Session):
    try:
        department = (
            db.query(Department)
            .filter(
                Department.id == department_id,
                Department.created_by == created_by,
                Department.deleted == False,
            )
            .first()
        )
        if not department:
            return None

        linked_jobs_count = (
            db.query(func.count(Job.id))
            .filter(
                Job.departmentId == department_id,
                Job.created_by == created_by,
                Job.deleted == False,
            )
            .scalar()
            or 0
        )

        if linked_jobs_count > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete department while jobs are assigned to it",
            )

        department.deleted = True
        db.commit()
        return {"message": "Department deleted"}

    except SQLAlchemyError:
        db.rollback()
        raise
