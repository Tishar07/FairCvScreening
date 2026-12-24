from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from models.User import User
from schemas.dashboard_schema import DashboardDataResponse
from services.dashboard_services import get_dashboard_data
from services.user_service import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/get_dashboard_data", response_model=DashboardDataResponse)
def getDashboardData(
    months: int = Query(6, ge=1, le=24),
    latest_limit: int = Query(5, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_dashboard_data(
            created_by=current_user.id,
            db=db,
            months=months,
            latest_limit=latest_limit,
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve dashboard data",
        )
