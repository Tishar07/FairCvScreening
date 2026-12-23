from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from models.User import User
from schemas.drive_schema import (
    ChatCVItemResponse,
    DriveFoldersResponse,
    EnsureDriveFoldersRequest,
    UploadPendingChatCVsRequest,
    UploadPendingChatCVsResponse,
)
from services.google_drive_service import (
    GoogleDriveError,
    ensure_user_folders,
    list_user_chat_cvs,
    upload_pending_chat_cvs,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/drive", tags=["Google Drive"])


def _drive_http_exception(status_code: int, detail: str) -> HTTPException:
    headers = {"X-Drive-Auth-Error": "true"} if status_code == status.HTTP_401_UNAUTHORIZED else None
    return HTTPException(status_code=status_code, detail=detail, headers=headers)


@router.post("/folders/ensure", response_model=DriveFoldersResponse)
def ensure_drive_folders(
    payload: EnsureDriveFoldersRequest | None = Body(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    token = (payload.access_token if payload else None) or current_user.google_access_token
    if not token:
        raise _drive_http_exception(
            status.HTTP_401_UNAUTHORIZED,
            "Google Drive access token is missing. Please sign in with Google.",
        )

    if payload and payload.access_token and payload.access_token != current_user.google_access_token:
        current_user.google_access_token = payload.access_token
        db.commit()
        db.refresh(current_user)

    try:
        folders = ensure_user_folders(access_token=token, user=current_user, db=db)
        return DriveFoldersResponse(**folders)
    except GoogleDriveError as exc:
        raise _drive_http_exception(exc.status_code, exc.message)


@router.get("/chat-cvs", response_model=list[ChatCVItemResponse])
def get_user_chat_cvs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return list_user_chat_cvs(db=db, user_id=current_user.id)


@router.post("/chat-cvs/upload", response_model=UploadPendingChatCVsResponse)
def upload_chat_cvs_to_drive(
    payload: UploadPendingChatCVsRequest | None = Body(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        result = upload_pending_chat_cvs(
            db=db,
            user=current_user,
            access_token=payload.access_token if payload else None,
            chat_cv_ids=payload.chat_cv_ids if payload else None,
        )
        return UploadPendingChatCVsResponse(**result)
    except GoogleDriveError as exc:
        raise _drive_http_exception(exc.status_code, exc.message)
