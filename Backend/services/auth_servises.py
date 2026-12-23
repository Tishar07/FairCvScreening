from datetime import datetime, timedelta, timezone
import logging

import httpx
import jwt
from google.auth.transport import requests
from google.oauth2 import id_token
from sqlalchemy.orm import Session

from core.config import settings
from models.User import User
from services.google_drive_service import GoogleDriveError, ensure_user_folders

logger = logging.getLogger(__name__)

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"


def verify_google_token(token: str) -> dict | None:
    try:
        id_info = id_token.verify_oauth2_token(
            token,
            requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
        return id_info
    except ValueError:
        return None


def verify_google_access_token(access_token: str) -> dict | None:
    token = (access_token or "").strip()
    if not token:
        return None

    try:
        with httpx.Client(timeout=20) as client:
            tokeninfo_resp = client.get(
                GOOGLE_TOKENINFO_URL,
                params={"access_token": token},
            )
            if not tokeninfo_resp.is_success:
                return None

            tokeninfo = tokeninfo_resp.json()
            audience = tokeninfo.get("aud") or tokeninfo.get("azp")
            if audience != settings.GOOGLE_CLIENT_ID:
                return None

            userinfo_resp = client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {token}"},
            )
            if not userinfo_resp.is_success:
                return None

            userinfo = userinfo_resp.json()
    except httpx.RequestError:
        return None

    email = userinfo.get("email") or tokeninfo.get("email")
    if not email:
        return None

    return {
        "sub": userinfo.get("sub") or tokeninfo.get("sub"),
        "email": email,
        "name": userinfo.get("name"),
        "scope": tokeninfo.get("scope", ""),
    }


def create_access_token(data: dict, expires_delta: timedelta = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def auth_google_user(
    token: str | None,
    db: Session,
    access_token: str | None = None,
):
    google_payload = None

    if access_token:
        google_payload = verify_google_access_token(access_token)
        if not google_payload:
            return None

    if token:
        id_payload = verify_google_token(token)
        if not id_payload:
            return None
        if google_payload and google_payload.get("email") != id_payload.get("email"):
            return None
        google_payload = google_payload or id_payload

    if not google_payload:
        return None

    email = google_payload.get("email")
    name = google_payload.get("name")
    sub = google_payload.get("sub")

    if not email:
        return None

    user = db.query(User).filter(User.email == email).first()

    if not user:
        user = User(
            email=email,
            username=name or email.split("@")[0],
            role="Admin",
            google_sub=sub,
            google_access_token=access_token,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        updated = False
        if sub and user.google_sub != sub:
            user.google_sub = sub
            updated = True
        if access_token and user.google_access_token != access_token:
            user.google_access_token = access_token
            updated = True
        if updated:
            db.commit()
            db.refresh(user)

    if access_token:
        try:
            ensure_user_folders(access_token=access_token, user=user, db=db)
        except GoogleDriveError as exc:
            logger.warning("Could not ensure Google Drive folders on login: %s", exc.message)

    jwt_token = create_access_token(
        data={"sub": str(user.id), "email": user.email, "role": user.role}
    )

    return {
        "access_token": jwt_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "role": user.role,
            "drive_folder_id": user.drive_folder_id,
        },
    }
