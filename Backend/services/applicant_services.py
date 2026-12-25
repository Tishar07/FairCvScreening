from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import httpx
from fastapi import Depends
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from core.config import settings
from core.database import get_db
from models.Applicant import Applicant
from models.Application import Application
from models.Cv import Cv
from models.Job import Job
from models.User import User

APPLICATION_COOLDOWN_DAYS = 30
ALREADY_APPLIED_MESSAGE = (
    "Applicant already made application to job specified within the last 30 days"
)


def _normalize_email(email: str | None) -> str:
    return (email or "").strip().lower()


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


def _opt_str(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item).strip() for item in value if item is not None and str(item).strip()]


def build_structured_cv(
    parsed_text: dict[str, Any] | None,
    firstName: str = "",
    lastName: str = "",
    email: str = "",
    phone: str = "",
) -> dict[str, Any]:
    """Normalize applicant/CV data into the StructuredCV schema expected by n8n_score_agent."""
    source = parsed_text if isinstance(parsed_text, dict) else {}
    fallback_name = f"{(firstName or '').strip()} {(lastName or '').strip()}".strip()

    work_experience: list[dict[str, Any]] = []
    raw_work = source.get("work_experience")
    if isinstance(raw_work, list):
        for entry in raw_work:
            if not isinstance(entry, dict):
                continue
            work_experience.append(
                {
                    "company": _opt_str(entry.get("company")),
                    "job_title": _opt_str(entry.get("job_title")),
                    "start_date": _opt_str(entry.get("start_date")),
                    "end_date": _opt_str(entry.get("end_date")),
                    "responsibilities": _str_list(entry.get("responsibilities")),
                }
            )

    return {
        "full_name": _opt_str(source.get("full_name")) or (fallback_name or None),
        "email": _opt_str(source.get("email")) or _opt_str(email),
        "phone": _opt_str(source.get("phone")) or _opt_str(phone),
        "summary": _opt_str(source.get("summary")),
        "education": _str_list(source.get("education")),
        "work_experience": work_experience,
        "skills": _str_list(source.get("skills")),
        "certifications": _str_list(source.get("certifications")),
        "projects": _str_list(source.get("projects")),
        "languages": _str_list(source.get("languages")),
    }


def parse_n8n_score_response(data: Any) -> dict[str, Any]:
    """Extract {output, score, status} from n8n_score_agent response (dict or 1-item list)."""
    payload = data
    if isinstance(payload, list):
        if not payload:
            raise ValueError("n8n_score_agent returned an empty list.")
        payload = payload[0]

    if not isinstance(payload, dict):
        raise ValueError("n8n_score_agent returned an unexpected response format.")

    output = payload.get("output")
    if output is None:
        output = ""
    elif not isinstance(output, str):
        output = str(output)

    raw_score = payload.get("score")
    if raw_score is None:
        raise ValueError("n8n_score_agent response is missing 'score'.")
    try:
        score = round(float(raw_score), 1)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"n8n_score_agent returned invalid score '{raw_score}'.") from exc

    status_value = _normalize_status(payload.get("status"))
    return {
        "output": output,
        "score": score,
        "status": status_value,
    }


async def call_n8n_score_agent(
    job_id: int,
    current_log_user_id: int | None,
    structured_cv: dict[str, Any],
    messages: str = "",
) -> dict[str, Any]:
    """Send StructuredCV and jobId to n8n_score_agent and return parsed evaluation."""
    payload = {
        "jobId": job_id,
        "currentLogUserId": current_log_user_id,
        "messages": messages,
        "cv": structured_cv,
    }

    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(
            settings.N8N_SCORE_AGENT,
            json=payload,
        )

    response.raise_for_status()
    return parse_n8n_score_response(response.json())


def find_recent_application_within_30_days(
    email: str,
    job_id: int,
    db: Session,
) -> Optional[Application]:
    """Return the most recent non-deleted application for email + job_id within 30 days, if any."""
    normalized_email = _normalize_email(email)
    if not normalized_email:
        return None

    cutoff = datetime.now(timezone.utc) - timedelta(days=APPLICATION_COOLDOWN_DAYS)
    return (
        db.query(Application)
        .join(Applicant, Application.applicant_id == Applicant.id)
        .join(Job, Job.id == Application.job_id)
        .filter(
            func.lower(func.trim(Applicant.email)) == normalized_email,
            Job.id == job_id,
            Applicant.deleted == False,
            Application.deleted == False,
            Job.deleted == False,
            Application.created_at >= cutoff,
        )
        .order_by(Application.created_at.desc())
        .first()
    )


def get_cv_for_user(cv_id: int, created_by: int, db: Session) -> Optional[Cv]:
    return (
        db.query(Cv)
        .filter(
            Cv.id == cv_id,
            Cv.created_by == created_by,
            Cv.deleted == False,
        )
        .first()
    )


def get_cv_by_id(cv_id: int, db: Session) -> Optional[Cv]:
    return (
        db.query(Cv)
        .filter(
            Cv.id == cv_id,
            Cv.deleted == False,
        )
        .first()
    )


def create_applicant(
    firstName:str,
    lastName:str,
    email:str,
    phone:str,
    created_by:int,
    jobId:int,
    parsed_text:dict[str,Any],
    score: float,
    status:str,
    ai_explanation: Optional[str] = None,
    file_url: str = "TBC",
    db:Session=Depends(get_db)
    ):
    try:
        recent_application = find_recent_application_within_30_days(
            email=email,
            job_id=jobId,
            db=db,
        )

        if recent_application is not None:
            return {
                "message": ALREADY_APPLIED_MESSAGE,
                "already_applied": True,
            }

        normalized_email = _normalize_email(email)
        cleaned_email = (email or "").strip()

        existing_applicant = (
            db.query(Applicant)
            .filter(
                func.lower(func.trim(Applicant.email)) == normalized_email,
                Applicant.created_by == created_by,
                Applicant.deleted == False,
            )
            .first()
        )

        if existing_applicant is not None:
            applicant_record = existing_applicant
            if firstName and firstName.strip():
                applicant_record.firstName = firstName.strip()
            if lastName and lastName.strip():
                applicant_record.lastName = lastName.strip()
            if phone and phone.strip():
                applicant_record.phone = phone.strip()
        else:
            applicant_record = Applicant(
                firstName=(firstName or "").strip(),
                lastName=(lastName or "").strip(),
                email=cleaned_email,
                phone=(phone or "").strip(),
                created_by=created_by,
            )
            db.add(applicant_record)
            db.flush()

        newCv = Cv(
            applicant_id=applicant_record.id,
            file_url=file_url or "TBC",
            parsed_text=parsed_text,
            created_by=created_by,
        )
        db.add(newCv)
        db.flush()

        newApplication = Application(
            applicant_id=applicant_record.id,
            job_id=jobId,
            cv_id=newCv.id,
            score=score,
            status=status,
            ai_score=score,
            ai_status=status,
            ai_explanation=ai_explanation,
            created_by=created_by,
        )
        
        db.add(newApplication)
        db.commit()
        db.refresh(newApplication)

        return newApplication

    except SQLAlchemyError:
        db.rollback()
        raise

def update_applicant(
    applicationId :int,
    applicantId: int,
    firstName: str,
    lastName: str,
    email: str,
    phone: str,
    parsed_text: dict[str, Any],
    created_by: int,
    status: Optional[str] = None,
    score: Optional[float] = None,
    db: Session = Depends(get_db)
):
    try:
        applicant = (
            db.query(Applicant)
            .filter(
                Applicant.id == applicantId,
                Applicant.created_by == created_by,
                Applicant.deleted ==False
            )
            .first()
        )

        if applicant is None:
            return None

        application = (
            db.query(Application)
            .filter(
                Application.id == applicationId,
                Application.applicant_id == applicantId,
                Application.created_by == created_by,
                Application.deleted == False
            )
            .first()
        )

        if application is None:
            return None

        # Update applicant
        applicant.firstName = firstName
        applicant.lastName = lastName
        applicant.email = email
        applicant.phone = phone

        # Preserve original AI status/score before applying human overrides
        if status is not None and status.strip():
            if getattr(application, "ai_status", None) is None:
                application.ai_status = getattr(application, "status", None)
            application.status = status.strip()

        if score is not None:
            if getattr(application, "ai_score", None) is None:
                application.ai_score = getattr(application, "score", None)
            application.score = score

        # Update CV
        if parsed_text:
            cv = (
                db.query(Cv)
                .filter(
                    Cv.id == application.cv_id,
                    Cv.created_by == created_by,
                    Cv.deleted == False
                )
                .first()
            )
            if cv is not None:
                cv.parsed_text = parsed_text
                db.flush()
                db.refresh(cv)

        db.commit()
        db.refresh(applicant)
        db.refresh(application)
        
        return {
            "message": "Applicant updated successfully",
            "applicant": applicant,
            "application": application
        }

    except SQLAlchemyError:
        db.rollback()
        raise



def get_applicantDetails(applicationId:int , db:Session =Depends(get_db)):
    try:

        applicationDetails = (
            db.query(Application)
            .filter(
                Application.id == applicationId,
                Application.deleted == False
            )
            .first()
        )

        if applicationDetails is None:
            return None
        
        cvDetails = (
            db.query(Cv)
            .filter(
                Cv.id == applicationDetails.cv_id,
                Cv.deleted == False
            )
            .first()
        )
        applicantDetails = (
            db.query(Applicant)
            .filter(Applicant.id == applicationDetails.applicant_id, Applicant.deleted == False)
            .first()
        )
        jobDetails = (
            db.query(Job)
            .filter(Job.id == applicationDetails.job_id, Job.deleted == False)
            .first()
        )

        return{
            "applicationDetails": applicationDetails,
            "CvDetails": cvDetails,
            "applicantDetails": applicantDetails,
            "jobDetails": {
                "id": jobDetails.id,
                "title": jobDetails.title
            } if jobDetails else None
        }
    
    except SQLAlchemyError:
        db.rollback()
        raise

def list_applications(skip:int=0,limit:int=10,db:Session=Depends(get_db)):
    try:
        rows = (
            db.query(Application, Applicant, Job.title)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.deleted == False,
                Applicant.deleted == False,
                Job.deleted == False
            )
            .order_by(Application.created_at.desc())
            .offset(skip)
            .limit(limit + 1)
            .all()
        )

        has_more = len(rows) > limit
        rows = rows[:limit]

        items = [
            {
                "id": application.id,
                "applicant_id": application.applicant_id,
                "job_id": application.job_id,
                "cv_id": application.cv_id,
                "score": application.score,
                "status": application.status,
                "created_by": application.created_by,
                "created_at": application.created_at,
                "firstName": applicant.firstName,
                "lastName": applicant.lastName,
                "email": applicant.email,
                "phone": applicant.phone,
                "jobTitle": job_title,
            }
            for application, applicant, job_title in rows
        ]

        total = (
            db.query(Application)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.deleted == False,
                Applicant.deleted == False,
                Job.deleted == False
            )
            .count()
        )

        return {
            "items" : items,
            "has_more" : has_more,
            "next_skip" : skip + len(items),
            "total": total
        }
    
    except SQLAlchemyError:
        raise


def delete_applicant(applicantId:int ,created_by:int , db:Session = Depends(get_db)):
    try:
        applicationsFound = True
        cvFound = True

        isDeletedApplicant = (
            db.query(Applicant)
            .filter(
                Applicant.id == applicantId,
                Applicant.deleted == False,
                Applicant.created_by == created_by
            )
            .first()
        )
        
        if isDeletedApplicant is None:
            return None
        
        isDeletedApplications = (
            db.query(Application)
            .filter(
                Application.applicant_id == applicantId,
                Application.created_by == created_by,
                Application.deleted == False
            )
            .all()
        )

        isDeletedCv = (
            db.query(Cv)
            .filter(
                Cv.applicant_id == applicantId,
                Cv.created_by == created_by,
                Cv.deleted == False
            )
            .all()
        )

        isDeletedApplicant.deleted = True

        if not isDeletedApplications:
            applicationsFound = False
        else:
            for applications in isDeletedApplications:
                applications.deleted = True

        if not isDeletedCv:
            cvFound = False
        else:
            for cv in isDeletedCv:
                cv.deleted = True

        db.commit()
        
        if not applicationsFound and not cvFound:
            return{
                "message":"No cv and applications of applicant was found to delete but applicant has been deleted"
            }
        if applicationsFound and not cvFound:
            return{
                "message":"No cv of applicant was found to delete but applicant and applications has been deleted"
            }
        
        if not applicationsFound and cvFound:
            return{
                "message":"No applications of applicant were found to delete but applicant and Cv has been deleted"
            }
        return {"message":"All applicant data has been deleted"}
                    
    except SQLAlchemyError:
        db.rollback()
        raise
    

    


