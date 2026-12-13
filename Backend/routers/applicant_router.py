from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from core.database import get_db
from services.applicant_services import (
    create_applicant,
    update_applicant,
    get_applicantDetails,
    list_applications,
    delete_applicant
)
from services.user_service import get_current_user
from models.User import User
from schemas.applicant_schema import (
    CreateApplicantRequest,
    UpdateApplicantRequest
)

router = APIRouter(prefix="/applicants", tags=["Applicants"])


@router.get("/get_applicantDetails/{applicationId}")
def getApplicantDetails(
    applicationId: int,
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
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        applications = list_applications(
            skip=skip,
            limit=limit,
            db=db
        )

        return applications

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve applications"
        )

@router.post("/createApplicant")
def createApplicant(
    applicant: CreateApplicantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        newApplicantCreated = create_applicant(
            applicant.firstName,
            applicant.lastName,
            applicant.email,
            applicant.phone,
            current_user.id,
            applicant.jobId,
            applicant.parsed_text,
            applicant.score,
            applicant.status,
            db=db
        )

        if newApplicantCreated is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Could not create applicant"
            )

        if isinstance(newApplicantCreated, dict) and "message" in newApplicantCreated:
            return newApplicantCreated

        return {"message": "Applicant successfully created"}

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create applicant"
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