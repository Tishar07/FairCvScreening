import json
import re
import uuid
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy.orm import Session

from core.config import settings
from models.ChatCV import ChatCV
from schemas.ocr import OutputFormat
from services.geminiOcr_services import ocr_service
from services.translation_service import build_n8n_language_fields

N8N_WEBHOOK = settings.N8N_WEBHOOK
BACKEND_DIR = Path(__file__).resolve().parent.parent


def is_pdf_upload(file: Any) -> bool:
    if file is None:
        return False
    content_type = (getattr(file, "content_type", None) or "").lower().split(";")[0].strip()
    filename = (getattr(file, "filename", None) or "").lower().strip()
    return content_type == "application/pdf" or filename.endswith(".pdf")


def save_chat_pdf_file(file_bytes: bytes, filename: str | None, user_id: int) -> str:
    base_upload_dir = Path(settings.CHAT_CV_UPLOAD_DIR)
    is_relative = not base_upload_dir.is_absolute()
    resolved_base = (BACKEND_DIR / base_upload_dir if is_relative else base_upload_dir).resolve()
    user_dir = (resolved_base / str(user_id)).resolve()
    user_dir.mkdir(parents=True, exist_ok=True)

    raw_name = Path(filename or "cv.pdf").name
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", raw_name).strip("._") or "cv.pdf"
    if not safe_name.lower().endswith(".pdf"):
        safe_name = f"{safe_name}.pdf"

    unique_name = f"{uuid.uuid4().hex}_{safe_name}"
    target_path = (user_dir / unique_name).resolve()
    target_path.relative_to(user_dir)
    target_path.write_bytes(file_bytes)

    if is_relative:
        return (base_upload_dir / str(user_id) / unique_name).as_posix()
    return str(target_path)


def create_chat_cv_record(
    db: Session,
    user_id: int,
    file_path: str,
    cv_data: Any = None,
) -> ChatCV:
    chat_cv = ChatCV(
        cvData=cv_data,
        filePath=file_path,
        created_by=user_id,
    )
    db.add(chat_cv)
    db.commit()
    db.refresh(chat_cv)
    return chat_cv


def extract_n8n_output(data: Any) -> str:
    if isinstance(data, list):
        if not data:
            return ""
        return extract_n8n_output(data[0])
    if isinstance(data, dict):
        for key in ("output", "message", "text", "response", "answer"):
            if key in data and data[key] is not None:
                val = data[key]
                return val if isinstance(val, str) else json.dumps(val)
        return json.dumps(data)
    if data is None:
        return ""
    return str(data)


def format_batch_chat_output(results: list[dict[str, Any]]) -> str:
    if not results:
        return ""
    if len(results) == 1:
        single = results[0]
        if single.get("status") == "error":
            return f"Failed to scan `{single['file_name']}`: {single.get('error', 'Unknown error')}"
        return single.get("output") or ""

    sections: list[str] = []
    for idx, item in enumerate(results, start=1):
        file_name = item.get("file_name") or f"Document {idx}"
        if item.get("status") == "error":
            sections.append(
                f"> **Document {idx} of {len(results)}:** `{file_name}`\n\n"
                f"Failed to scan `{file_name}`: {item.get('error', 'Unknown error')}"
            )
        else:
            output_text = (item.get("output") or "").strip()
            sections.append(
                f"> **Document {idx} of {len(results)}:** `{file_name}`\n\n{output_text}"
            )
    return "\n\n---\n\n".join(sections)


async def send_chat_to_n8n(
    message: str,
    job_id: int | None = None,
    current_log_user_id: int | None = None,
    file=None,
    session_id: int | str | None = None,
    cv_result_holder: dict[str, Any] | None = None,
    file_path: str | None = None,
    language: str = "en",
):
    cv_data = None

    if file:
        file_bytes = await file.read()

        if not file_bytes:
            raise ValueError("Uploaded file is empty.")

        cv_data = await ocr_service.extract_text(
            file_bytes=file_bytes,
            mime_type=file.content_type or "application/octet-stream",
            output_format=OutputFormat.STRUCTURED_JSON,
        )
        if cv_result_holder is not None:
            cv_result_holder["cv_data"] = cv_data

    payload = {
        "messages": message,
        "sessionId": str(session_id) if session_id is not None else None,
        "jobId": job_id,
        "currentLogUserId": current_log_user_id,
        "cv": cv_data,
        "filePath": file_path,
        **build_n8n_language_fields(language),
    }

    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(
            N8N_WEBHOOK,
            json=payload,
        )

    response.raise_for_status()

    try:
        return response.json()
    except ValueError:
        return {"output": response.text}
