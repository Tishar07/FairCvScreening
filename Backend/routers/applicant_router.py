import json
import re
from pathlib import Path
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from core.database import get_db
from models.Job import Job
from models.User import User
from schemas.applicant_schema import (
    CreateApplicantRequest,
    UpdateApplicantRequest,
)
from services.applicant_services import (
    ALREADY_APPLIED_MESSAGE,
    build_structured_cv,
    call_n8n_score_agent,
    create_applicant,
    delete_applicant,
    find_recent_application_within_30_days,
    get_applicantDetails,
    get_cv_by_id,
    get_cv_for_user,
    list_applications,
    update_applicant,
)
from services.geminiOcr_services import SUPPORTED_MIME_TYPES
from services.google_drive_service import (
    GoogleDriveError,
    download_drive_file_bytes,
    upload_applicant_cv_to_drive,
)
from services.translation_service import (
    get_language_info,
    resolve_request_language,
    translation_service,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/applicants", tags=["Applicants"])

_EXTENSION_MIME_MAP = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".heic": "image/heic",
    ".heif": "image/heif",
}


def _resolve_cv_mime_type(upload_file: Any) -> str:
    raw_type = (getattr(upload_file, "content_type", None) or "").lower().split(";")[0].strip()
    if raw_type in SUPPORTED_MIME_TYPES:
        return raw_type
    suffix = Path(getattr(upload_file, "filename", None) or "").suffix.lower()
    if suffix in _EXTENSION_MIME_MAP:
        return _EXTENSION_MIME_MAP[suffix]
    return raw_type or "application/octet-stream"


async def _parse_create_applicant_request(
    request: Request,
) -> tuple[CreateApplicantRequest, Any]:
    content_type = (request.headers.get("content-type") or "").lower()
    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_file = form.get("file")
        uploaded_file = raw_file if hasattr(raw_file, "read") else None

        if "payload" in form:
            raw_payload = json.loads(str(form["payload"]))
            if not isinstance(raw_payload, dict):
                raise ValueError("Invalid applicant payload.")
            if form.get("google_access_token") and not raw_payload.get("google_access_token"):
                raw_payload["google_access_token"] = str(form["google_access_token"])
            return CreateApplicantRequest.model_validate(raw_payload), uploaded_file

        raw_parsed = form.get("parsed_text")
        if isinstance(raw_parsed, str):
            parsed_text = json.loads(raw_parsed) if raw_parsed.strip() else {}
        elif isinstance(raw_parsed, dict):
            parsed_text = raw_parsed
        else:
            parsed_text = {}

        data_dict: dict[str, Any] = {
            "firstName": form.get("firstName", ""),
            "lastName": form.get("lastName", ""),
            "email": form.get("email", ""),
            "phone": form.get("phone", ""),
            "jobId": form.get("jobId"),
            "parsed_text": parsed_text,
            "score": form.get("score") if form.get("score") not in (None, "") else 0.0,
            "status": form.get("status") or "Pending",
            "ai_explanation": form.get("ai_explanation") or None,
            "override_reason": form.get("override_reason") or None,
            "google_access_token": form.get("google_access_token") or None,
            "language": form.get("language") or None,
        }
        return CreateApplicantRequest.model_validate(data_dict), uploaded_file

    body = await request.json()
    return CreateApplicantRequest.model_validate(body), None


def _upload_cv_bytes_best_effort(
    *,
    db: Session,
    current_user: User,
    cv_id: int,
    file_bytes: bytes,
    filename: str | None,
    mime_type: str,
    access_token: str | None,
) -> tuple[dict[str, Any], str]:
    cv_record = get_cv_for_user(cv_id=cv_id, created_by=current_user.id, db=db)
    if cv_record is None:
        return (
            {
                "status": "error",
                "cv_id": cv_id,
                "detail": "CV record not found for Google Drive upload.",
            },
            "TBC",
        )

    try:
        drive_result = upload_applicant_cv_to_drive(
            db=db,
            user=current_user,
            cv=cv_record,
            file_bytes=file_bytes,
            filename=filename,
            mime_type=mime_type,
            access_token=access_token,
        )
        return (
            {
                "status": "uploaded",
                "cv_id": cv_id,
                **drive_result,
            },
            cv_record.file_url,
        )
    except GoogleDriveError as exc:
        return (
            {
                "status": "auth_required" if exc.status_code == status.HTTP_401_UNAUTHORIZED else "error",
                "cv_id": cv_id,
                "detail": exc.message,
            },
            cv_record.file_url,
        )


@router.get("/get_applicantDetails/{applicationId}")
def getApplicantDetails(
    applicationId: int,
    language: Optional[str] = Query(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        applicantDetails = get_applicantDetails(applicationId, db)

        if applicantDetails is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Applicant not found"
            )

        effective_lang = resolve_request_language(language, x_app_language, accept_language)
        app_row = applicantDetails.get("applicationDetails")
        if effective_lang != "en" and app_row is not None and getattr(app_row, "ai_explanation", None):
            lang_info = get_language_info(effective_lang)
            original_explanation = app_row.ai_explanation
            translated_explanation = translation_service.translate_text(
                original_explanation,
                effective_lang,
                preserve_if_already_target=True,
            )
            serialized_app = {
                "id": app_row.id,
                "applicant_id": app_row.applicant_id,
                "job_id": app_row.job_id,
                "cv_id": app_row.cv_id,
                "score": app_row.score,
                "status": app_row.status,
                "ai_score": getattr(app_row, "ai_score", app_row.score),
                "ai_status": getattr(app_row, "ai_status", app_row.status),
                "ai_explanation": translated_explanation,
                "original_english_explanation": original_explanation,
                "language": lang_info["code"],
                "language_name": lang_info["name"],
                "created_by": app_row.created_by,
                "created_at": app_row.created_at,
                "deleted": app_row.deleted,
            }
            return {
                **applicantDetails,
                "applicationDetails": serialized_app,
            }

        return applicantDetails

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve applicant details"
        )

@router.get("/list_applications")
def listApplications(
    skip: int = 0,
    limit: int = 10,
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        applications = list_applications(
            skip=skip,
            limit=limit,
            db=db,
            search=search,
        )

        return applications

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve applications"
        )

@router.post("/createApplicant")
async def createApplicant(
    request: Request,
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        applicant, uploaded_file = await _parse_create_applicant_request(request)
    except (ValidationError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid applicant request: {str(exc)}",
        )

    effective_lang = resolve_request_language(
        applicant.language,
        x_app_language,
        accept_language,
    )
    lang_info = get_language_info(effective_lang)

    file_bytes: bytes | None = None
    filename: str | None = None
    mime_type = "application/pdf"
    if uploaded_file is not None:
        raw_bytes = await uploaded_file.read()
        if raw_bytes:
            mime_type = _resolve_cv_mime_type(uploaded_file)
            if mime_type not in SUPPORTED_MIME_TYPES:
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail=f"Unsupported CV format '{mime_type}'. Supported: {sorted(SUPPORTED_MIME_TYPES)}",
                )
            file_bytes = raw_bytes
            filename = getattr(uploaded_file, "filename", None) or "cv.pdf"

    try:
        job = (
            db.query(Job)
            .filter(
                Job.id == applicant.jobId,
                Job.deleted == False,
            )
            .first()
        )
        if job is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job not found",
            )

        recent_application = find_recent_application_within_30_days(
            email=applicant.email,
            job_id=applicant.jobId,
            db=db,
        )
        if recent_application is not None:
            return {
                "message": ALREADY_APPLIED_MESSAGE,
                "already_applied": True,
            }

        structured_cv = build_structured_cv(
            parsed_text=applicant.parsed_text,
            firstName=applicant.firstName,
            lastName=applicant.lastName,
            email=applicant.email,
            phone=applicant.phone,
        )
        try:
            score_result = await call_n8n_score_agent(
                job_id=applicant.jobId,
                current_log_user_id=current_user.id,
                structured_cv=structured_cv,
                language=effective_lang,
            )
        except httpx.HTTPStatusError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"n8n_score_agent workflow error ({exc.response.status_code}): {exc.response.text}",
            )
        except httpx.RequestError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Could not reach n8n_score_agent workflow: {str(exc)}",
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(exc),
            )

        # Keep canonical English internally (DB & audit log) while returning localized output
        prepared_explanation = translation_service.prepare_output_and_audit(
            score_result["output"],
            effective_lang,
        )

        newApplicantCreated = create_applicant(
            applicant.firstName,
            applicant.lastName,
            applicant.email,
            applicant.phone,
            current_user.id,
            applicant.jobId,
            applicant.parsed_text,
            score_result["score"],
            score_result["status"],
            ai_explanation=prepared_explanation["canonical_english"],
            job_title=getattr(job, "title", None),
            actor_name=getattr(current_user, "username", None)
            or getattr(current_user, "email", None),
            override_reason=applicant.override_reason,
            db=db,
        )

        if newApplicantCreated is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Could not create applicant"
            )

        if isinstance(newApplicantCreated, dict) and "message" in newApplicantCreated:
            return newApplicantCreated

        drive_upload: dict[str, Any] | None = None
        file_url = "TBC"
        if file_bytes:
            drive_upload, file_url = _upload_cv_bytes_best_effort(
                db=db,
                current_user=current_user,
                cv_id=newApplicantCreated.cv_id,
                file_bytes=file_bytes,
                filename=filename,
                mime_type=mime_type,
                access_token=applicant.google_access_token,
            )

        return {
            "message": "Applicant successfully created",
            "application_id": newApplicantCreated.id,
            "applicant_id": newApplicantCreated.applicant_id,
            "cv_id": newApplicantCreated.cv_id,
            "score": newApplicantCreated.score,
            "status": newApplicantCreated.status,
            "ai_score": getattr(newApplicantCreated, "ai_score", newApplicantCreated.score),
            "ai_status": getattr(newApplicantCreated, "ai_status", newApplicantCreated.status),
            "output": prepared_explanation["display_text"],
            "ai_explanation": prepared_explanation["display_text"],
            "original_english_explanation": prepared_explanation["canonical_english"],
            "language": lang_info["code"],
            "language_name": lang_info["name"],
            "file_url": file_url,
            "drive_upload": drive_upload,
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create applicant"
        )


@router.post("/uploadCvToDrive/{cv_id}")
async def uploadApplicantCvToDrive(
    cv_id: int,
    file: UploadFile = File(...),
    access_token: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cv_record = get_cv_for_user(cv_id=cv_id, created_by=current_user.id, db=db)
    if cv_record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="CV not found",
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    mime_type = _resolve_cv_mime_type(file)
    if mime_type not in SUPPORTED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported CV format '{mime_type}'. Supported: {sorted(SUPPORTED_MIME_TYPES)}",
        )

    try:
        result = upload_applicant_cv_to_drive(
            db=db,
            user=current_user,
            cv=cv_record,
            file_bytes=file_bytes,
            filename=file.filename or "cv.pdf",
            mime_type=mime_type,
            access_token=access_token,
        )
        return {
            "status": "uploaded",
            "cv_id": cv_record.id,
            "file_url": cv_record.file_url,
            **result,
        }
    except GoogleDriveError as exc:
        headers = (
            {"X-Drive-Auth-Error": "true"}
            if exc.status_code == status.HTTP_401_UNAUTHORIZED
            else None
        )
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
            headers=headers,
        )


@router.get("/viewCvPdf/{cv_id}")
def viewApplicantCvPdf(
    cv_id: int,
    access_token: Optional[str] = Header(None, alias="X-Google-Access-Token"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cv_record = get_cv_by_id(cv_id=cv_id, db=db)
    if cv_record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="CV not found",
        )

    if not cv_record.file_url or cv_record.file_url.strip().upper() == "TBC":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No Google Drive CV link is stored for this applicant.",
        )

    try:
        file_bytes, mime_type, filename = download_drive_file_bytes(
            db=db,
            user=current_user,
            file_url=cv_record.file_url,
            access_token=access_token,
        )
    except GoogleDriveError as exc:
        headers = (
            {"X-Drive-Auth-Error": "true"}
            if exc.status_code == status.HTTP_401_UNAUTHORIZED
            else None
        )
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
            headers=headers,
        )

    safe_filename = re.sub(r'[^A-Za-z0-9._ -]+', "_", Path(filename).name or "cv.pdf").strip() or "cv.pdf"
    return Response(
        content=file_bytes,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{safe_filename}"',
            "Cache-Control": "no-store",
        },
    )

@router.put("/updateApplicant/{applicationId}/{applicantId}")
def updateApplicant(
    applicationId: int,
    applicantId: int,
    applicant: UpdateApplicantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        extra_update_kwargs = {}
        if applicant.score is not None:
            extra_update_kwargs["score"] = applicant.score
        if applicant.override_reason is not None:
            extra_update_kwargs["override_reason"] = applicant.override_reason
        updatedApplicant = update_applicant(
            applicationId=applicationId,
            applicantId=applicantId,
            firstName=applicant.firstName,
            lastName=applicant.lastName,
            email=applicant.email,
            phone=applicant.phone,
            parsed_text=applicant.parsed_text,
            created_by=current_user.id,
            status=applicant.status,
            **extra_update_kwargs,
            db=db
        )

        if updatedApplicant is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Applicant not found"
            )

        return updatedApplicant

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update applicant"
        )

@router.delete("/deleteApplicant/{applicantId}")
def deleteApplicant(
    applicantId: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        deletedApplicant = delete_applicant(
            applicantId=applicantId,
            created_by=current_user.id,
            db=db
        )

        if deletedApplicant is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Applicant not found"
            )

        return deletedApplicant

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete applicant"
        )