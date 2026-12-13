import json
from typing import Any

import httpx

from core.config import settings
from schemas.ocr import OutputFormat
from services.geminiOcr_services import ocr_service

N8N_WEBHOOK = settings.N8N_WEBHOOK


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


async def send_chat_to_n8n(
    message: str,
    job_id: int | None = None,
    current_log_user_id: int | None = None,
    file=None,
    session_id: int | str | None = None,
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

    payload = {
        "messages": message,
        "sessionId": str(session_id) if session_id is not None else None,
        "jobId": job_id,
        "currentLogUserId": current_log_user_id,
        "cv": cv_data,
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
