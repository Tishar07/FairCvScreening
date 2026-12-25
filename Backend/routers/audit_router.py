from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from models.User import User
from schemas.audit_schema import (
    ApplicationAuditTrailResponse,
    AuditLogListResponse,
    CounterfactualProbeRequest,
)
from services.audit_services import (
    get_application_audit_trail,
    list_audit_logs,
)
from services.fairness_evaluation_services import (
    evaluate_system_fairness,
    run_counterfactual_fairness_probe,
)
from services.translation_service import (
    resolve_request_language,
    translation_service,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/audit", tags=["AI Audit & Fairness"])


@router.get("/logs", response_model=AuditLogListResponse)
def getAuditLogs(
    skip: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    actor_type: Optional[str] = Query(None),
    event_category: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    application_id: Optional[int] = Query(None),
    job_id: Optional[int] = Query(None),
    only_overrides: bool = Query(False),
    search: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        effective_lang = resolve_request_language(language, x_app_language, accept_language)
        result = list_audit_logs(
            db=db,
            created_by=current_user.id,
            skip=skip,
            limit=limit,
            actor_type=actor_type,
            event_category=event_category,
            action=action,
            application_id=application_id,
            job_id=job_id,
            only_overrides=only_overrides,
            search=search,
        )
        return translation_service.localize_audit_log_response(result, effective_lang)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve AI audit logs",
        )


@router.get("/application/{application_id}", response_model=ApplicationAuditTrailResponse)
def getApplicationAuditTrail(
    application_id: int,
    language: Optional[str] = Query(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        effective_lang = resolve_request_language(language, x_app_language, accept_language)
        result = get_application_audit_trail(
            db=db,
            application_id=application_id,
            created_by=current_user.id,
        )
        return translation_service.localize_audit_log_response(result, effective_lang)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve application audit trail",
        )


@router.get("/fairness-evaluation")
def getFairnessEvaluation(
    language: Optional[str] = Query(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        effective_lang = resolve_request_language(language, x_app_language, accept_language)
        report = evaluate_system_fairness(db=db, created_by=current_user.id)
        return translation_service.localize_fairness_report(report, effective_lang)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to compute fairness evaluation",
        )


@router.post("/fairness-evaluation/counterfactual-probe")
async def runCounterfactualProbe(
    payload: CounterfactualProbeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return await run_counterfactual_fairness_probe(
            db=db,
            created_by=current_user.id,
            job_id=payload.job_id,
            skills=payload.skills,
            include_live_n8n=payload.include_live_n8n,
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run counterfactual fairness probe",
        )
