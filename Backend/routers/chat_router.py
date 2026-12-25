import io
import json
from pathlib import Path
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Body, Depends, File, Form, Header, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from core.database import get_db
from models import User
from schemas.chat_schema import ChatFileScanResult, ChatSendResponse
from schemas.conversation_schema import (
    ConversationListResponse,
    ConversationMessagesResponse,
    ConversationSchema,
    CreateConversationRequest,
)
from services.chat_services import (
    BACKEND_DIR,
    create_chat_cv_record,
    extract_n8n_output,
    format_batch_chat_output,
    is_pdf_upload,
    save_chat_pdf_file,
    send_chat_to_n8n,
)
from services.conversation_services import (
    create_conversation as create_conversation_service,
    delete_conversation as delete_conversation_service,
    get_conversation_by_id,
    get_conversation_messages as get_conversation_messages_service,
    get_user_conversations as get_user_conversations_service,
    save_chat_turn,
)
from services.google_drive_service import GoogleDriveError, upload_pending_chat_cvs
from services.translation_service import (
    get_language_info,
    resolve_request_language,
    translation_service,
)
from services.user_service import get_current_user

router = APIRouter(prefix="/chat", tags=["Chat"])


@router.post("/createConversation", response_model=ConversationSchema)
def create_conversation(
    payload: Optional[CreateConversationRequest] = Body(None),
    message: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    try:
        resolved_message = payload.message if payload is not None else (message or "")
        conversation = create_conversation_service(db, current_log_user.id, resolved_message)

        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="No conversation created",
            )

        return conversation

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )


@router.get("/conversations", response_model=ConversationListResponse)
def list_conversations(
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    try:
        return get_user_conversations_service(
            db=db,
            current_user_id=current_log_user.id,
            page=page,
            page_size=page_size,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve conversations: {str(e)}",
        )


@router.get("/conversations/{conversation_id}/messages", response_model=ConversationMessagesResponse)
def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    try:
        result = get_conversation_messages_service(
            db=db,
            conversation_id=conversation_id,
            current_user_id=current_log_user.id,
        )
        if result is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve conversation messages: {str(e)}",
        )


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    try:
        deleted = delete_conversation_service(
            db=db,
            conversation_id=conversation_id,
            current_user_id=current_log_user.id,
        )
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        return {"detail": "Conversation deleted", "id": conversation_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete conversation: {str(e)}",
        )


def _cleanup_saved_file(file_path: str | None) -> None:
    if not file_path:
        return
    saved = Path(file_path)
    resolved = saved if saved.is_absolute() else (BACKEND_DIR / saved)
    resolved.unlink(missing_ok=True)


def _collect_uploaded_files(
    file: UploadFile | None,
    files: list[UploadFile] | None,
) -> list[Any]:
    collected: list[Any] = []
    if file is not None:
        collected.append(file)
    if isinstance(files, (list, tuple)):
        collected.extend(item for item in files if item is not None)
    return collected


def _sync_uploaded_chat_cvs_to_drive(
    db: Session,
    current_user: User,
    chat_cv_ids: list[int],
) -> dict[str, Any] | None:
    if not chat_cv_ids:
        return None

    token = (getattr(current_user, "google_access_token", None) or "").strip()
    if not token:
        return {
            "status": "auth_required",
            "uploaded_count": 0,
            "failed_count": 0,
            "pending_count": len(chat_cv_ids),
            "detail": "Google Drive access token is missing. Please sign in with Google to sync PDFs.",
        }

    try:
        summary = upload_pending_chat_cvs(
            db=db,
            user=current_user,
            chat_cv_ids=chat_cv_ids,
        )
        return {
            "status": "uploaded" if summary["failed_count"] == 0 else "partial",
            "pending_count": summary["failed_count"],
            **summary,
        }
    except GoogleDriveError as exc:
        if exc.status_code == status.HTTP_401_UNAUTHORIZED:
            return {
                "status": "auth_required",
                "uploaded_count": 0,
                "failed_count": 0,
                "pending_count": len(chat_cv_ids),
                "detail": exc.message,
            }
        return {
            "status": "error",
            "uploaded_count": 0,
            "failed_count": len(chat_cv_ids),
            "pending_count": len(chat_cv_ids),
            "detail": exc.message,
        }


class _BufferedUploadFile:
    """In-memory UploadFile wrapper so streaming handlers can read bytes after request parsing."""

    def __init__(self, filename: str | None, content_type: str | None, data: bytes):
        self.filename = filename
        self.content_type = content_type
        self._buffer = io.BytesIO(data)

    async def read(self, size: int = -1) -> bytes:
        return self._buffer.read(size)

    async def seek(self, offset: int) -> int:
        return self._buffer.seek(offset)


def _resolve_chat_conversation(
    db: Session,
    current_user_id: int,
    session_id: int | None,
    cleaned_message: str,
    upload_files: list[Any],
) -> tuple[int, ConversationSchema]:
    if session_id is not None:
        existing = get_conversation_by_id(db, session_id, current_user_id)
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        return session_id, ConversationSchema.model_validate(existing)

    if len(upload_files) > 1:
        first_name = getattr(upload_files[0], "filename", None) or "CVs"
        title_seed = cleaned_message or f"Review {len(upload_files)} CVs ({first_name})"
    elif len(upload_files) == 1:
        first_name = getattr(upload_files[0], "filename", None)
        title_seed = cleaned_message or (first_name or "CV Review")
    else:
        title_seed = cleaned_message or "CV Review"

    conversation = create_conversation_service(db, current_user_id, title_seed)
    return conversation.id, conversation


async def _scan_single_uploaded_file(
    *,
    upload_file: Any,
    cleaned_message: str,
    job_id: int | None,
    session_id: int,
    current_user_id: int,
    db: Session,
    raise_on_error: bool,
    language: str = "en",
) -> tuple[dict[str, Any], Any, int | None]:
    uploaded_file_name = getattr(upload_file, "filename", None) or "uploaded_file"
    pdf_upload = is_pdf_upload(upload_file)
    saved_file_path: str | None = None
    cv_result_holder: dict[str, Any] = {}

    if pdf_upload:
        pdf_bytes = await upload_file.read()
        if not pdf_bytes:
            if raise_on_error:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Uploaded file is empty.",
                )
            return (
                {
                    "file_name": uploaded_file_name,
                    "status": "error",
                    "chat_cv_id": None,
                    "output": None,
                    "error": "Uploaded file is empty.",
                },
                None,
                None,
            )
        await upload_file.seek(0)
        saved_file_path = save_chat_pdf_file(
            file_bytes=pdf_bytes,
            filename=uploaded_file_name,
            user_id=current_user_id,
        )

    try:
        n8n_kwargs: dict[str, Any] = {
            "message": cleaned_message,
            "job_id": job_id,
            "current_log_user_id": current_user_id,
            "session_id": session_id,
            "file": upload_file,
            "cv_result_holder": cv_result_holder,
            "language": language,
        }
        if pdf_upload:
            n8n_kwargs["file_path"] = saved_file_path

        n8n_response = await send_chat_to_n8n(**n8n_kwargs)
    except ValueError as e:
        _cleanup_saved_file(saved_file_path)
        if raise_on_error:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
        return (
            {
                "file_name": uploaded_file_name,
                "status": "error",
                "chat_cv_id": None,
                "output": None,
                "error": str(e),
            },
            None,
            None,
        )
    except httpx.HTTPStatusError as e:
        _cleanup_saved_file(saved_file_path)
        detail = f"n8n workflow error ({e.response.status_code}): {e.response.text}"
        if raise_on_error:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)
        return (
            {
                "file_name": uploaded_file_name,
                "status": "error",
                "chat_cv_id": None,
                "output": None,
                "error": detail,
            },
            None,
            None,
        )
    except httpx.RequestError as e:
        _cleanup_saved_file(saved_file_path)
        detail = f"Could not reach n8n workflow: {str(e)}"
        if raise_on_error:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)
        return (
            {
                "file_name": uploaded_file_name,
                "status": "error",
                "chat_cv_id": None,
                "output": None,
                "error": detail,
            },
            None,
            None,
        )
    except Exception as e:
        _cleanup_saved_file(saved_file_path)
        if raise_on_error:
            raise
        return (
            {
                "file_name": uploaded_file_name,
                "status": "error",
                "chat_cv_id": None,
                "output": None,
                "error": str(e) or "Failed to scan file.",
            },
            None,
            None,
        )

    chat_cv_id: int | None = None
    if pdf_upload and saved_file_path is not None:
        try:
            chat_cv = create_chat_cv_record(
                db=db,
                user_id=current_user_id,
                file_path=saved_file_path,
                cv_data=cv_result_holder.get("cv_data"),
            )
            chat_cv_id = chat_cv.id
        except Exception:
            _cleanup_saved_file(saved_file_path)
            raise

    raw_output_text = extract_n8n_output(n8n_response)
    prepared = translation_service.prepare_output_and_audit(raw_output_text, language)
    output_text = prepared["display_text"]
    result_entry: dict[str, Any] = {
        "file_name": uploaded_file_name,
        "status": "scanned",
        "chat_cv_id": chat_cv_id,
        "cv_data": cv_result_holder.get("cv_data"),
        "output": output_text,
        "error": None,
    }
    if language != "en":
        result_entry["canonical_english"] = prepared["canonical_english"]
        result_entry["language"] = prepared["language"]
        result_entry["language_name"] = prepared["language_name"]
    return (
        result_entry,
        n8n_response,
        chat_cv_id,
    )


def _persist_scan_turn(
    *,
    db: Session,
    session_id: int,
    current_user_id: int,
    cleaned_message: str,
    job_id: int | None,
    upload_files: list[Any],
    results: list[dict[str, Any]],
    n8n_responses: list[Any],
    created_chat_cv_ids: list[int],
    language: str = "en",
) -> tuple[str, Any]:
    if len(upload_files) <= 1:
        uploaded_file_name = (
            getattr(upload_files[0], "filename", None) or None
            if upload_files
            else None
        )
        if results:
            output_text = results[0]["output"]
            n8n_response = n8n_responses[0]
            canonical_english = results[0].get("canonical_english")
        else:
            raw_output = extract_n8n_output(n8n_responses[0])
            prepared = translation_service.prepare_output_and_audit(raw_output, language)
            output_text = prepared["display_text"]
            canonical_english = prepared["canonical_english"]
            n8n_response = n8n_responses[0]

        ai_data_to_save = n8n_response
        if language != "en":
            lang_info = get_language_info(language)
            if isinstance(n8n_response, dict):
                ai_data_to_save = {
                    **n8n_response,
                    "language": lang_info["code"],
                    "language_name": lang_info["name"],
                    "canonical_english": canonical_english,
                }
            else:
                ai_data_to_save = {
                    "output": output_text,
                    "raw": n8n_response,
                    "language": lang_info["code"],
                    "language_name": lang_info["name"],
                    "canonical_english": canonical_english,
                }

        save_chat_turn(
            db=db,
            conversation_id=session_id,
            current_user_id=current_user_id,
            user_message=cleaned_message,
            ai_output=output_text,
            file_name=uploaded_file_name,
            job_id=job_id,
            ai_data=ai_data_to_save,
        )
        return output_text, ai_data_to_save

    file_names = [
        getattr(item, "filename", None) or f"Document {idx}"
        for idx, item in enumerate(upload_files, start=1)
    ]
    combined_output = format_batch_chat_output(results)
    batch_outputs = [
        item["output"]
        for item in results
        if item.get("status") == "scanned" and item.get("output") is not None
    ]
    ai_data: dict[str, Any] = {
        "batch_outputs": batch_outputs,
        "results": results,
    }
    if language != "en":
        lang_info = get_language_info(language)
        ai_data["language"] = lang_info["code"]
        ai_data["language_name"] = lang_info["name"]
    extra_user_data = {"chat_cv_ids": created_chat_cv_ids} if created_chat_cv_ids else None
    save_chat_turn(
        db=db,
        conversation_id=session_id,
        current_user_id=current_user_id,
        user_message=cleaned_message,
        ai_output=combined_output,
        file_name=", ".join(file_names),
        job_id=job_id,
        ai_data=ai_data,
        file_names=file_names,
        extra_user_data=extra_user_data,
    )
    return combined_output, ai_data


async def _send_text_only_to_n8n(
    *,
    cleaned_message: str,
    job_id: int | None,
    current_user_id: int,
    session_id: int,
    language: str = "en",
) -> Any:
    try:
        return await send_chat_to_n8n(
            message=cleaned_message,
            job_id=job_id,
            current_log_user_id=current_user_id,
            session_id=session_id,
            file=None,
            language=language,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"n8n workflow error ({e.response.status_code}): {e.response.text}",
        )
    except httpx.RequestError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach n8n workflow: {str(e)}",
        )


@router.post("/send", response_model=ChatSendResponse)
async def send_chat(
    message: str = Form(""),
    job_id: Optional[int] = Form(None),
    session_id: Optional[int] = Form(None),
    language: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    files: Optional[list[UploadFile]] = File(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    current_log_user_id = current_log_user.id
    effective_lang = resolve_request_language(language, x_app_language, accept_language)
    lang_info = get_language_info(effective_lang)
    cleaned_message = (message or "").strip()
    upload_files = _collect_uploaded_files(file, files)

    if not cleaned_message and not upload_files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either a message or a file is required.",
        )

    session_id, conversation = _resolve_chat_conversation(
        db=db,
        current_user_id=current_log_user_id,
        session_id=session_id,
        cleaned_message=cleaned_message,
        upload_files=upload_files,
    )

    results: list[dict[str, Any]] = []
    n8n_responses: list[Any] = []
    created_chat_cv_ids: list[int] = []

    if not upload_files:
        n8n_response = await _send_text_only_to_n8n(
            cleaned_message=cleaned_message,
            job_id=job_id,
            current_user_id=current_log_user_id,
            session_id=session_id,
            language=effective_lang,
        )
        n8n_responses.append(n8n_response)
    else:
        raise_on_error = len(upload_files) == 1
        for upload_file in upload_files:
            file_result, n8n_resp, chat_cv_id = await _scan_single_uploaded_file(
                upload_file=upload_file,
                cleaned_message=cleaned_message,
                job_id=job_id,
                session_id=session_id,
                current_user_id=current_log_user_id,
                db=db,
                raise_on_error=raise_on_error,
                language=effective_lang,
            )
            results.append(file_result)
            if n8n_resp is not None:
                n8n_responses.append(n8n_resp)
            if chat_cv_id is not None:
                created_chat_cv_ids.append(chat_cv_id)

        if not any(item.get("status") == "scanned" for item in results):
            first_error = results[0].get("error") or "Failed to scan uploaded PDFs."
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=first_error,
            )

    output_text, response_data = _persist_scan_turn(
        db=db,
        session_id=session_id,
        current_user_id=current_log_user_id,
        cleaned_message=cleaned_message,
        job_id=job_id,
        upload_files=upload_files,
        results=results,
        n8n_responses=n8n_responses,
        created_chat_cv_ids=created_chat_cv_ids,
        language=effective_lang,
    )

    drive_upload = _sync_uploaded_chat_cvs_to_drive(
        db=db,
        current_user=current_log_user,
        chat_cv_ids=created_chat_cv_ids,
    )

    return ChatSendResponse(
        session_id=session_id,
        conversation=conversation,
        output=output_text,
        data=response_data,
        chat_cv_ids=created_chat_cv_ids,
        results=[ChatFileScanResult(**item) for item in results],
        drive_upload=drive_upload,
        language=lang_info["code"],
        language_name=lang_info["name"],
    )


@router.post("/send-stream")
async def send_chat_stream(
    message: str = Form(""),
    job_id: Optional[int] = Form(None),
    session_id: Optional[int] = Form(None),
    language: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    files: Optional[list[UploadFile]] = File(None),
    x_app_language: Optional[str] = Header(None, alias="X-App-Language"),
    accept_language: Optional[str] = Header(None, alias="Accept-Language"),
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    current_log_user_id = current_log_user.id
    effective_lang = resolve_request_language(language, x_app_language, accept_language)
    lang_info = get_language_info(effective_lang)
    cleaned_message = (message or "").strip()
    raw_upload_files = _collect_uploaded_files(file, files)

    if not cleaned_message and not raw_upload_files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either a message or a file is required.",
        )

    buffered_files: list[_BufferedUploadFile] = []
    for item in raw_upload_files:
        file_bytes = await item.read()
        buffered_files.append(
            _BufferedUploadFile(
                filename=getattr(item, "filename", None),
                content_type=getattr(item, "content_type", None),
                data=file_bytes,
            )
        )

    resolved_session_id, conversation = _resolve_chat_conversation(
        db=db,
        current_user_id=current_log_user_id,
        session_id=session_id,
        cleaned_message=cleaned_message,
        upload_files=buffered_files,
    )

    async def event_stream():
        yield json.dumps(
            {
                "type": "session",
                "session_id": resolved_session_id,
                "conversation": conversation.model_dump(mode="json"),
                "language": lang_info["code"],
                "language_name": lang_info["name"],
            }
        ) + "\n"

        results: list[dict[str, Any]] = []
        n8n_responses: list[Any] = []
        created_chat_cv_ids: list[int] = []

        if not buffered_files:
            try:
                n8n_response = await _send_text_only_to_n8n(
                    cleaned_message=cleaned_message,
                    job_id=job_id,
                    current_user_id=current_log_user_id,
                    session_id=resolved_session_id,
                    language=effective_lang,
                )
            except HTTPException as exc:
                yield json.dumps({"type": "error", "detail": exc.detail}) + "\n"
                return
            n8n_responses.append(n8n_response)
        else:
            total = len(buffered_files)
            for idx, upload_file in enumerate(buffered_files):
                file_name = upload_file.filename or f"Document {idx + 1}"
                yield json.dumps(
                    {
                        "type": "progress",
                        "index": idx,
                        "total": total,
                        "file_name": file_name,
                        "status": "scanning",
                    }
                ) + "\n"

                file_result, n8n_resp, chat_cv_id = await _scan_single_uploaded_file(
                    upload_file=upload_file,
                    cleaned_message=cleaned_message,
                    job_id=job_id,
                    session_id=resolved_session_id,
                    current_user_id=current_log_user_id,
                    db=db,
                    raise_on_error=False,
                    language=effective_lang,
                )
                results.append(file_result)
                if n8n_resp is not None:
                    n8n_responses.append(n8n_resp)
                if chat_cv_id is not None:
                    created_chat_cv_ids.append(chat_cv_id)

                yield json.dumps(
                    {
                        "type": "file_result",
                        "index": idx,
                        "total": total,
                        "result": file_result,
                    }
                ) + "\n"

            if not any(item.get("status") == "scanned" for item in results):
                first_error = results[0].get("error") or "Failed to scan uploaded PDFs."
                yield json.dumps({"type": "error", "detail": first_error}) + "\n"
                return

        output_text, response_data = _persist_scan_turn(
            db=db,
            session_id=resolved_session_id,
            current_user_id=current_log_user_id,
            cleaned_message=cleaned_message,
            job_id=job_id,
            upload_files=buffered_files,
            results=results,
            n8n_responses=n8n_responses,
            created_chat_cv_ids=created_chat_cv_ids,
            language=effective_lang,
        )

        drive_upload = _sync_uploaded_chat_cvs_to_drive(
            db=db,
            current_user=current_log_user,
            chat_cv_ids=created_chat_cv_ids,
        )

        yield json.dumps(
            {
                "type": "done",
                "session_id": resolved_session_id,
                "conversation": conversation.model_dump(mode="json"),
                "output": output_text,
                "data": response_data,
                "chat_cv_ids": created_chat_cv_ids,
                "results": results,
                "drive_upload": drive_upload,
                "language": lang_info["code"],
                "language_name": lang_info["name"],
            }
        ) + "\n"

    return StreamingResponse(event_stream(), media_type="application/x-ndjson")

