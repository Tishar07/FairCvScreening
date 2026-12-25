import json
import re
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import httpx
from sqlalchemy.orm import Session

from core.config import settings
from models.ChatCV import ChatCV
from models.Cv import Cv
from models.User import User

DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"
DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder"
BACKEND_DIR = Path(__file__).resolve().parent.parent


class GoogleDriveError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _escape_drive_query(value: str) -> str:
    return value.replace("\\", "\\\\").replace("'", "\\'")


def _sanitize_folder_name(name: str) -> str:
    cleaned = re.sub(r"[/\\]+", "_", (name or "").strip())
    return cleaned or "user"


def _strip_uuid_prefix(filename: str) -> str:
    return re.sub(r"^[0-9a-f]{32}_", "", filename)


def _raise_for_drive_response(response: httpx.Response, action: str) -> None:
    if response.is_success:
        return
    detail = response.text
    try:
        payload = response.json()
        detail = payload.get("error", {}).get("message") or detail
    except ValueError:
        pass
    status_code = response.status_code if response.status_code in (400, 401, 403, 404) else 502
    raise GoogleDriveError(f"Google Drive {action} failed: {detail}", status_code=status_code)


def get_google_userinfo(access_token: str, client: httpx.Client | None = None) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {access_token}"}
    if client is not None:
        resp = client.get(GOOGLE_USERINFO_URL, headers=headers)
    else:
        with httpx.Client(timeout=30) as temp_client:
            resp = temp_client.get(GOOGLE_USERINFO_URL, headers=headers)

    if not resp.is_success:
        status_code = 401 if resp.status_code in (401, 403) else 502
        raise GoogleDriveError("Invalid or expired Google access token.", status_code=status_code)

    return resp.json()


def resolve_user_folder_name(
    access_token: str,
    user: User | None = None,
    client: httpx.Client | None = None,
) -> str:
    if user is not None:
        candidate = (
            getattr(user, "email", None)
            or getattr(user, "google_sub", None)
            or getattr(user, "username", None)
        )
        if candidate:
            return _sanitize_folder_name(candidate)
        if getattr(user, "id", None) is not None:
            return f"user_{user.id}"

    userinfo = get_google_userinfo(access_token, client=client)
    candidate = userinfo.get("email") or userinfo.get("sub") or userinfo.get("name")
    return _sanitize_folder_name(candidate or "user")


def find_or_create_folder(
    client: httpx.Client,
    access_token: str,
    folder_name: str,
    parent_id: str | None = None,
) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {access_token}"}
    escaped_name = _escape_drive_query(folder_name)
    parent_clause = f"'{_escape_drive_query(parent_id)}' in parents" if parent_id else "'root' in parents"
    query = (
        f"name = '{escaped_name}' "
        f"and mimeType = '{DRIVE_FOLDER_MIME}' "
        f"and {parent_clause} "
        f"and trashed = false"
    )

    search_resp = client.get(
        DRIVE_FILES_URL,
        headers=headers,
        params={
            "q": query,
            "fields": "files(id, name)",
            "spaces": "drive",
            "pageSize": 1,
        },
    )
    _raise_for_drive_response(search_resp, "folder lookup")
    files = search_resp.json().get("files", [])
    if files:
        return files[0]

    metadata: dict[str, Any] = {
        "name": folder_name,
        "mimeType": DRIVE_FOLDER_MIME,
    }
    if parent_id:
        metadata["parents"] = [parent_id]

    create_resp = client.post(
        DRIVE_FILES_URL,
        headers=headers,
        params={"fields": "id, name"},
        json=metadata,
    )
    _raise_for_drive_response(create_resp, "folder creation")
    return create_resp.json()


def ensure_user_folders(
    access_token: str,
    user: User | None = None,
    db: Session | None = None,
    root_folder_name: str | None = None,
) -> dict[str, str]:
    token = (access_token or "").strip()
    if not token:
        raise GoogleDriveError(
            "Google Drive access token is missing. Please sign in with Google.",
            status_code=401,
        )

    root_name = _sanitize_folder_name(root_folder_name or settings.GOOGLE_DRIVE_ROOT_FOLDER)

    with httpx.Client(timeout=30) as client:
        user_folder_name = resolve_user_folder_name(token, user=user, client=client)
        root_folder = find_or_create_folder(client, token, root_name, parent_id=None)
        user_folder = find_or_create_folder(
            client,
            token,
            user_folder_name,
            parent_id=root_folder["id"],
        )

    if db is not None and user is not None:
        user.drive_folder_id = user_folder["id"]
        db.commit()
        db.refresh(user)

    return {
        "root_folder_id": root_folder["id"],
        "root_folder_name": root_folder["name"],
        "user_folder_id": user_folder["id"],
        "user_folder_name": user_folder["name"],
    }


def resolve_local_pdf_path(file_path: str) -> Path:
    raw = Path(file_path)
    resolved = raw.resolve() if raw.is_absolute() else (BACKEND_DIR / raw).resolve()
    if not raw.is_absolute():
        backend_root = BACKEND_DIR.resolve()
        try:
            resolved.relative_to(backend_root)
        except ValueError as exc:
            raise FileNotFoundError(f"Invalid file path: {file_path}") from exc
    if not resolved.is_file():
        raise FileNotFoundError(f"PDF file not found at {file_path}")
    return resolved


def upload_file_bytes_to_drive(
    access_token: str,
    file_bytes: bytes,
    filename: str,
    folder_id: str,
    mime_type: str = "application/pdf",
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Upload raw file bytes directly to a Google Drive folder via multipart upload."""
    target_name = Path(filename or "cv.pdf").name or "cv.pdf"
    resolved_mime = (mime_type or "application/pdf").split(";")[0].strip() or "application/pdf"

    boundary = f"themiscv_{uuid.uuid4().hex}"
    metadata = json.dumps({"name": target_name, "parents": [folder_id]}).encode("utf-8")
    body = (
        f"--{boundary}\r\n"
        "Content-Type: application/json; charset=UTF-8\r\n\r\n"
    ).encode("utf-8") + metadata + (
        f"\r\n--{boundary}\r\n"
        f"Content-Type: {resolved_mime}\r\n\r\n"
    ).encode("utf-8") + file_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": f"multipart/related; boundary={boundary}",
    }

    request_kwargs = {
        "headers": headers,
        "params": {"uploadType": "multipart", "fields": "id, name, webViewLink, parents"},
        "content": body,
    }
    if client is not None:
        resp = client.post(DRIVE_UPLOAD_URL, **request_kwargs)
    else:
        with httpx.Client(timeout=60) as temp_client:
            resp = temp_client.post(DRIVE_UPLOAD_URL, **request_kwargs)

    _raise_for_drive_response(resp, "file upload")
    return resp.json()


def upload_pdf_to_drive(
    access_token: str,
    file_path: str,
    folder_id: str,
    drive_filename: str | None = None,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    resolved_path = resolve_local_pdf_path(file_path)
    pdf_bytes = resolved_path.read_bytes()
    target_name = drive_filename or _strip_uuid_prefix(resolved_path.name)
    return upload_file_bytes_to_drive(
        access_token=access_token,
        file_bytes=pdf_bytes,
        filename=target_name,
        folder_id=folder_id,
        mime_type="application/pdf",
        client=client,
    )


def upload_applicant_cv_to_drive(
    db: Session,
    user: User,
    cv: Cv,
    file_bytes: bytes,
    filename: str | None = None,
    mime_type: str = "application/pdf",
    access_token: str | None = None,
) -> dict[str, Any]:
    """Upload an applicant's CV bytes directly to the user's Google Drive folder and update Cv.file_url."""
    token = (access_token or getattr(user, "google_access_token", None) or "").strip()
    if not token:
        raise GoogleDriveError(
            "Google Drive access token is missing. Please sign in with Google to grant Drive access.",
            status_code=401,
        )

    if access_token and access_token != getattr(user, "google_access_token", None):
        user.google_access_token = token
        db.commit()
        db.refresh(user)

    folders = ensure_user_folders(token, user=user, db=db)
    drive_file = upload_file_bytes_to_drive(
        access_token=token,
        file_bytes=file_bytes,
        filename=filename or "cv.pdf",
        folder_id=folders["user_folder_id"],
        mime_type=mime_type,
    )

    drive_id = drive_file["id"]
    web_view_link = drive_file.get("webViewLink") or f"https://drive.google.com/file/d/{drive_id}/view"
    cv.file_url = web_view_link
    db.commit()
    db.refresh(cv)

    return {
        "folder": folders,
        "drive_file_id": drive_id,
        "name": drive_file.get("name"),
        "webViewLink": web_view_link,
    }


_DRIVE_FILE_ID_PATH_RE = re.compile(r"/(?:file|document)/d/([a-zA-Z0-9_-]+)")


def extract_drive_file_id(file_url: str | None) -> str | None:
    """Extract the Google Drive file ID from a stored Drive webViewLink or share URL."""
    raw = (file_url or "").strip()
    if not raw or raw.upper() == "TBC":
        return None

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host not in {"drive.google.com", "docs.google.com"}:
        return None

    match = _DRIVE_FILE_ID_PATH_RE.search(parsed.path or "")
    if match:
        return match.group(1)

    query_ids = parse_qs(parsed.query or "").get("id")
    if query_ids and query_ids[0].strip():
        candidate = query_ids[0].strip()
        if re.fullmatch(r"[a-zA-Z0-9_-]+", candidate):
            return candidate

    return None


def download_drive_file_bytes(
    db: Session,
    user: User,
    file_url: str,
    access_token: str | None = None,
) -> tuple[bytes, str, str]:
    """Fetch a CV file's raw bytes from Google Drive for inline viewing."""
    file_id = extract_drive_file_id(file_url)
    if not file_id:
        raise GoogleDriveError("Invalid or unsupported Google Drive CV link.", status_code=400)

    token = (access_token or getattr(user, "google_access_token", None) or "").strip()
    if not token:
        raise GoogleDriveError(
            "Google Drive access token is missing. Please sign in with Google to view this CV.",
            status_code=401,
        )

    if access_token and access_token != getattr(user, "google_access_token", None):
        user.google_access_token = token
        db.commit()
        db.refresh(user)

    headers = {"Authorization": f"Bearer {token}"}
    with httpx.Client(timeout=60) as client:
        meta_resp = client.get(
            f"{DRIVE_FILES_URL}/{file_id}",
            headers=headers,
            params={"fields": "id, name, mimeType"},
        )
        _raise_for_drive_response(meta_resp, "file metadata lookup")
        meta = meta_resp.json()

        filename = str(meta.get("name") or "cv.pdf").strip() or "cv.pdf"
        mime_type = str(meta.get("mimeType") or "application/pdf").split(";")[0].strip()

        if mime_type == "application/vnd.google-apps.document":
            media_resp = client.get(
                f"{DRIVE_FILES_URL}/{file_id}/export",
                headers=headers,
                params={"mimeType": "application/pdf"},
            )
            mime_type = "application/pdf"
            if not filename.lower().endswith(".pdf"):
                filename = f"{filename}.pdf"
        else:
            media_resp = client.get(
                f"{DRIVE_FILES_URL}/{file_id}",
                headers=headers,
                params={"alt": "media"},
            )

        _raise_for_drive_response(media_resp, "file download")
        return media_resp.content, mime_type or "application/pdf", filename


def list_user_chat_cvs(db: Session, user_id: int) -> list[ChatCV]:
    return (
        db.query(ChatCV)
        .filter(
            ChatCV.created_by == user_id,
            ChatCV.deleted == False,
        )
        .order_by(ChatCV.created_at.desc(), ChatCV.id.desc())
        .all()
    )


def upload_pending_chat_cvs(
    db: Session,
    user: User,
    access_token: str | None = None,
    chat_cv_ids: list[int] | None = None,
) -> dict[str, Any]:
    token = (access_token or getattr(user, "google_access_token", None) or "").strip()
    if not token:
        raise GoogleDriveError(
            "Google Drive access token is missing. Please sign in with Google to grant Drive access.",
            status_code=401,
        )

    if access_token and access_token != getattr(user, "google_access_token", None):
        user.google_access_token = token
        db.commit()
        db.refresh(user)

    folders = ensure_user_folders(token, user=user, db=db)

    query = db.query(ChatCV).filter(
        ChatCV.created_by == user.id,
        ChatCV.deleted == False,
        ChatCV.drive_file_id.is_(None),
    )
    if chat_cv_ids:
        query = query.filter(ChatCV.id.in_(chat_cv_ids))

    pending_rows = query.order_by(ChatCV.created_at.asc(), ChatCV.id.asc()).all()

    uploaded: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []

    if not pending_rows:
        return {
            "folder": folders,
            "uploaded": uploaded,
            "failed": failed,
            "uploaded_count": 0,
            "failed_count": 0,
        }

    with httpx.Client(timeout=60) as client:
        for row in pending_rows:
            try:
                drive_file = upload_pdf_to_drive(
                    access_token=token,
                    file_path=row.filePath,
                    folder_id=folders["user_folder_id"],
                    client=client,
                )
                row.drive_file_id = drive_file["id"]
                db.commit()
                db.refresh(row)
                uploaded.append(
                    {
                        "chat_cv_id": row.id,
                        "filePath": row.filePath,
                        "drive_file_id": drive_file["id"],
                        "name": drive_file.get("name"),
                        "webViewLink": drive_file.get("webViewLink"),
                    }
                )
            except FileNotFoundError as exc:
                failed.append(
                    {
                        "chat_cv_id": row.id,
                        "filePath": row.filePath,
                        "error": str(exc),
                    }
                )
            except GoogleDriveError as exc:
                if exc.status_code == 401:
                    raise
                failed.append(
                    {
                        "chat_cv_id": row.id,
                        "filePath": row.filePath,
                        "error": exc.message,
                    }
                )

    return {
        "folder": folders,
        "uploaded": uploaded,
        "failed": failed,
        "uploaded_count": len(uploaded),
        "failed_count": len(failed),
    }
