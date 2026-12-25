from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from models.User import User
from schemas.department_schema import CreateDepartmentRequest
from services.department_services import (
    create_department,
    delete_department,
    getAll_department,
    get_departmentDetails,
    get_department_stats,
    get_departments,
    update_department,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/departments", tags=["departments"])


@router.get("/list_departments")
def list_deparments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        departments = getAll_department(db=db, created_by=current_user.id)
        return departments
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error retrieving Departments",
        )


@router.get("/get_departments")
def list_departments_paginated(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return get_departments(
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
            detail="Failed to retrieve departments",
        )


@router.post("/createDepartment")
def createDepartment(
    department: CreateDepartmentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        new_department = create_department(
            name=department.name,
            created_by=current_user.id,
            db=db,
        )
        if new_department is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Could not create department!",
            )
        return "Department Successfully Created"
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed service to create department",
        )


@router.get("/get_department_stats")
def get_departmentStats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_department_stats(created_by=current_user.id, db=db)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve department stats",
        )


@router.get("/{department_id}")
def getDepartmentDetails(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        department = get_departmentDetails(
            department_id=department_id,
            created_by=current_user.id,
            db=db,
        )
        if department is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Department not found",
            )
        return department
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error retrieving department",
        )


@router.put("/updateDepartment/{department_id}")
def updateDepartment(
    department_id: int,
    department: CreateDepartmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        updated_department = update_department(
            department_id=department_id,
            name=department.name,
            created_by=current_user.id,
            db=db,
        )
        if updated_department is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No department was updated!",
            )
        return "Department Updated Successfully"
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )


@router.delete("/deleteDepartment/{department_id}")
def deleteDepartment(
    department_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        response = delete_department(
            department_id=department_id,
            created_by=current_user.id,
            db=db,
        )
        if response is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No department deleted!",
            )
        return response
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error in deleting department",
        )
