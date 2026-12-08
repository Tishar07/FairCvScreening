from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from core.database import get_db
from services.user_service import get_current_user
from models.User import User
from services.department_services import getAll_department

router = APIRouter(prefix="/departments" ,tags=["departments"])

@router.get("/list_departments")
def list_deparments(db: Session = Depends(get_db) , current_user: User=Depends(get_current_user)):
    try:
        departments = getAll_department(db=db,created_by=current_user.id)
        return departments
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error retrieving Departments"
        )