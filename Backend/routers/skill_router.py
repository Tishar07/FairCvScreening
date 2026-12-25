from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from models.User import User
from schemas.skill_schema import CreateSkillRequest
from services.skill_services import (
    create_skill,
    delete_skill,
    get_all_skills,
    get_skillDetails,
    get_skill_stats,
    get_skills,
    update_skill,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/skills", tags=["Skills"])


@router.get("/get_all_skills")
def list_all_skills(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return get_all_skills(created_by=current_user.id, db=db)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve skills",
        )


@router.get("/list_skills")
def list_skills(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return get_skills(
            db=db,
            created_by=current_user.id,
            page=page,
            page_size=page_size,
            search=search,
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve skills",
        )


@router.post("/createSkill")
def createSkill(
    skill: CreateSkillRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        new_skill = create_skill(
            name=skill.name,
            created_by=current_user.id,
            db=db,
        )
        if new_skill is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Could not create skill!",
            )
        return "Skill Successfully Created"
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed service to create skill",
        )


@router.get("/get_skill_stats")
def get_skillStats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_skill_stats(created_by=current_user.id, db=db)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve skill stats",
        )


@router.get("/{skill_id}")
def getSkillDetails(
    skill_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        skill = get_skillDetails(
            skill_id=skill_id,
            created_by=current_user.id,
            db=db,
        )
        if skill is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Skill not found",
            )
        return skill
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error retrieving skill",
        )


@router.put("/updateSkill/{skill_id}")
def updateSkill(
    skill_id: int,
    skill: CreateSkillRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        updated_skill = update_skill(
            skill_id=skill_id,
            name=skill.name,
            created_by=current_user.id,
            db=db,
        )
        if updated_skill is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No skill was updated!",
            )
        return "Skill Updated Successfully"
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )


@router.delete("/deleteSkill/{skill_id}")
def deleteSkill(
    skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        response = delete_skill(
            skill_id=skill_id,
            created_by=current_user.id,
            db=db,
        )
        if response is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No skill deleted!",
            )
        return response
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error in deleting skill",
        )
