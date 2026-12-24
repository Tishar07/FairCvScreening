from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from models.Applicant import Applicant
from models.Application import Application
from models.Department import Department
from models.Job import Job


def _calculate_monthly_change(current_value: float | int, previous_value: float | int) -> str:
    if previous_value == 0:
        pct = 100.0 if current_value > 0 else 0.0
    else:
        pct = ((current_value - previous_value) / previous_value) * 100.0
    return f"{round(pct, 1)}%"


def _normalize_status(value: Any) -> str:
    cleaned = str(value or "").strip()
    lowered = cleaned.lower()
    if lowered == "shortlisted":
        return "Shortlisted"
    if lowered == "rejected":
        return "Rejected"
    if lowered == "pending":
        return "Pending"
    return cleaned or "Pending"


def _build_recent_month_keys(months: int, now: datetime) -> list[tuple[int, int]]:
    year = now.year
    month = now.month
    keys: list[tuple[int, int]] = []

    for _ in range(months):
        keys.append((year, month))
        month -= 1
        if month < 1:
            month = 12
            year -= 1

    keys.reverse()
    return keys


def _score_bucket_index(score: float | None) -> int:
    val = float(score or 0.0)
    if val <= 20:
        return 0
    if val <= 40:
        return 1
    if val <= 60:
        return 2
    if val <= 80:
        return 3
    return 4


def get_dashboard_data(
    created_by: int,
    db: Session,
    months: int = 6,
    latest_limit: int = 5,
    top_jobs_limit: int = 6,
) -> dict[str, Any]:
    try:
        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        # 1. Applicant & Job KPI queries
        applicant_filter = (
            Applicant.created_by == created_by,
            Applicant.deleted == False,
        )
        total_applicants = (
            db.query(func.count(Applicant.id)).filter(*applicant_filter).scalar() or 0
        )
        applicants_prev_month = (
            db.query(func.count(Applicant.id))
            .filter(*applicant_filter, Applicant.created_at < month_start)
            .scalar()
            or 0
        )

        job_filter = (
            Job.created_by == created_by,
            Job.deleted == False,
        )
        jobs = db.query(Job).filter(*job_filter).all()

        active_jobs = 0
        active_jobs_prev_month = 0
        total_openings = 0
        job_meta_by_id: dict[int, dict[str, Any]] = {}

        for job in jobs:
            is_active = (job.status or "").strip().upper() == "ACTIVE"
            if is_active:
                active_jobs += 1
                total_openings += int(job.numOpenings or 0)
                if isinstance(job.created_at, datetime) and job.created_at < month_start:
                    active_jobs_prev_month += 1

            job_meta_by_id[job.id] = {
                "jobId": job.id,
                "title": job.title,
                "status": job.status,
                "numOpenings": int(job.numOpenings or 0),
                "departmentId": job.departmentId,
                "applicationsCount": 0,
                "shortlistedCount": 0,
                "pendingCount": 0,
                "rejectedCount": 0,
                "scoreSum": 0.0,
            }

        # 2. Departments lookup
        departments = (
            db.query(Department)
            .filter(
                Department.created_by == created_by,
                Department.deleted == False,
            )
            .all()
        )
        dept_stats_by_id: dict[int, dict[str, Any]] = {
            dept.id: {
                "departmentId": dept.id,
                "departmentName": dept.name,
                "applicationsCount": 0,
                "shortlistedCount": 0,
                "activeJobsCount": 0,
            }
            for dept in departments
        }
        for job in jobs:
            if job.departmentId in dept_stats_by_id and (job.status or "").strip().upper() == "ACTIVE":
                dept_stats_by_id[job.departmentId]["activeJobsCount"] += 1

        # 3. Applications joined with Applicant and Job (already ordered newest first)
        application_rows = (
            db.query(Application, Applicant, Job.title, Job.departmentId)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.created_by == created_by,
                Application.deleted == False,
                Applicant.deleted == False,
                Job.deleted == False,
            )
            .order_by(Application.created_at.desc(), Application.id.desc())
            .all()
        )

        month_keys = _build_recent_month_keys(months, now)
        monthly_map: dict[tuple[int, int], dict[str, int]] = {
            key: {"total": 0, "shortlisted": 0, "rejected": 0, "pending": 0}
            for key in month_keys
        }

        bucket_labels = ["0-20%", "21-40%", "41-60%", "61-80%", "81-100%"]
        bucket_counts = [0, 0, 0, 0, 0]

        total_applications = len(application_rows)
        shortlisted_count = 0
        rejected_count = 0
        pending_count = 0

        shortlisted_prev_month = 0
        total_score_sum = 0.0
        prev_score_sum = 0.0
        prev_score_count = 0

        latest_applicants: list[dict[str, Any]] = []

        for idx, (application, applicant, job_title, department_id) in enumerate(application_rows):
            normalized_status = _normalize_status(application.status)
            score_val = float(application.score or 0.0)
            total_score_sum += score_val

            created_at = getattr(application, "created_at", None)
            is_before_month_start = (
                isinstance(created_at, datetime) and created_at < month_start
            )
            if is_before_month_start:
                prev_score_sum += score_val
                prev_score_count += 1

            if normalized_status == "Shortlisted":
                shortlisted_count += 1
                if is_before_month_start:
                    shortlisted_prev_month += 1
            elif normalized_status == "Rejected":
                rejected_count += 1
            else:
                pending_count += 1

            # Monthly trend
            if isinstance(created_at, datetime):
                m_key = (created_at.year, created_at.month)
                if m_key in monthly_map:
                    monthly_map[m_key]["total"] += 1
                    if normalized_status == "Shortlisted":
                        monthly_map[m_key]["shortlisted"] += 1
                    elif normalized_status == "Rejected":
                        monthly_map[m_key]["rejected"] += 1
                    else:
                        monthly_map[m_key]["pending"] += 1

            # Score distribution
            bucket_counts[_score_bucket_index(score_val)] += 1

            # Department aggregation
            if department_id in dept_stats_by_id:
                dept_stats_by_id[department_id]["applicationsCount"] += 1
                if normalized_status == "Shortlisted":
                    dept_stats_by_id[department_id]["shortlistedCount"] += 1

            # Job aggregation
            if application.job_id in job_meta_by_id:
                j_entry = job_meta_by_id[application.job_id]
                j_entry["applicationsCount"] += 1
                j_entry["scoreSum"] += score_val
                if normalized_status == "Shortlisted":
                    j_entry["shortlistedCount"] += 1
                elif normalized_status == "Rejected":
                    j_entry["rejectedCount"] += 1
                else:
                    j_entry["pendingCount"] += 1

            # Latest applicants slice
            if idx < latest_limit:
                full_name = " ".join(
                    part for part in [applicant.firstName, applicant.lastName] if part
                ).strip() or f"Applicant #{applicant.id}"
                latest_applicants.append(
                    {
                        "applicationId": application.id,
                        "applicantId": applicant.id,
                        "jobId": application.job_id,
                        "jobTitle": job_title,
                        "name": full_name,
                        "email": applicant.email or "",
                        "score": round(score_val, 1),
                        "status": normalized_status,
                        "createdAt": (
                            created_at.isoformat()
                            if isinstance(created_at, datetime)
                            else None
                        ),
                    }
                )

        avg_match_score = (
            round(total_score_sum / total_applications, 1)
            if total_applications > 0
            else 0.0
        )
        prev_avg_match_score = (
            prev_score_sum / prev_score_count
            if prev_score_count > 0
            else 0.0
        )
        avg_score_change = (
            _calculate_monthly_change(avg_match_score, prev_avg_match_score)
            if prev_score_count > 0
            else "0.0%"
        )

        monthly_applications = [
            {
                "month": f"{year:04d}-{month:02d}",
                "label": datetime(year, month, 1).strftime("%b %Y"),
                "total": monthly_map[(year, month)]["total"],
                "shortlisted": monthly_map[(year, month)]["shortlisted"],
                "rejected": monthly_map[(year, month)]["rejected"],
                "pending": monthly_map[(year, month)]["pending"],
            }
            for year, month in month_keys
        ]

        applications_per_department = sorted(
            dept_stats_by_id.values(),
            key=lambda item: (-item["applicationsCount"], item["departmentName"].lower()),
        )

        score_distribution = [
            {"range": label, "count": count}
            for label, count in zip(bucket_labels, bucket_counts)
        ]

        top_jobs_sorted = sorted(
            job_meta_by_id.values(),
            key=lambda item: (-item["applicationsCount"], -item["jobId"]),
        )[:top_jobs_limit]

        top_jobs = [
            {
                "jobId": item["jobId"],
                "title": item["title"],
                "status": item["status"],
                "numOpenings": item["numOpenings"],
                "applicationsCount": item["applicationsCount"],
                "shortlistedCount": item["shortlistedCount"],
                "pendingCount": item["pendingCount"],
                "rejectedCount": item["rejectedCount"],
                "avgScore": (
                    round(item["scoreSum"] / item["applicationsCount"], 1)
                    if item["applicationsCount"] > 0
                    else 0.0
                ),
            }
            for item in top_jobs_sorted
        ]

        return {
            "overview": {
                "totalApplicants": total_applicants,
                "totalApplicantsChange": _calculate_monthly_change(
                    total_applicants, applicants_prev_month
                ),
                "totalApplications": total_applications,
                "activeJobs": active_jobs,
                "activeJobsChange": _calculate_monthly_change(
                    active_jobs, active_jobs_prev_month
                ),
                "totalOpenings": total_openings,
                "shortlistedCount": shortlisted_count,
                "shortlistedChange": _calculate_monthly_change(
                    shortlisted_count, shortlisted_prev_month
                ),
                "averageMatchScore": avg_match_score,
                "averageMatchScoreChange": avg_score_change,
            },
            "monthlyApplications": monthly_applications,
            "screeningStatus": {
                "total": total_applications,
                "shortlisted": shortlisted_count,
                "rejected": rejected_count,
                "pending": pending_count,
            },
            "applicationsPerDepartment": applications_per_department,
            "scoreDistribution": score_distribution,
            "topJobs": top_jobs,
            "latestApplicants": latest_applicants,
        }

    except SQLAlchemyError:
        raise
