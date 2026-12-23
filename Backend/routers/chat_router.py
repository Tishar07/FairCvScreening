from pathlib import Path
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from core.database import get_db
from models import User
from schemas.chat_schema import ChatSendResponse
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


@router.post("/send", response_model=ChatSendResponse)
async def send_chat(
    message: str = Form(""),
    job_id: Optional[int] = Form(None),
    session_id: Optional[int] = Form(None),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_log_user: User = Depends(get_current_user),
):
    current_log_user_id = current_log_user.id
    cleaned_message = (message or "").strip()

    if not cleaned_message and file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either a message or a file is required.",
        )

    if session_id is not None:
        existing = get_conversation_by_id(db, session_id, current_log_user_id)
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        conversation = ConversationSchema.model_validate(existing)
    else:
        title_seed = cleaned_message or (file.filename if file and file.filename else "CV Review")
        conversation = create_conversation_service(db, current_log_user_id, title_seed)
        session_id = conversation.id

    uploaded_file_name = file.filename if file and file.filename else None
    pdf_upload = is_pdf_upload(file)
    saved_file_path: str | None = None
    cv_result_holder: dict[str, Any] = {}

    if pdf_upload and file is not None:
        pdf_bytes = await file.read()
        if not pdf_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )
        await file.seek(0)
        saved_file_path = save_chat_pdf_file(
            file_bytes=pdf_bytes,
            filename=uploaded_file_name,
            user_id=current_log_user_id,
        )

    try:
        n8n_kwargs: dict[str, Any] = {
            "message": cleaned_message,
            "job_id": job_id,
            "current_log_user_id": current_log_user_id,
            "session_id": session_id,
            "file": file,
        }
        if pdf_upload:
            n8n_kwargs["cv_result_holder"] = cv_result_holder
            n8n_kwargs["file_path"] = saved_file_path

        n8n_response = await send_chat_to_n8n(**n8n_kwargs)
    except ValueError as e:
        _cleanup_saved_file(saved_file_path)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )
    except httpx.HTTPStatusError as e:
        _cleanup_saved_file(saved_file_path)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"n8n workflow error ({e.response.status_code}): {e.response.text}",
        )
    except httpx.RequestError as e:
        _cleanup_saved_file(saved_file_path)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach n8n workflow: {str(e)}",
        )
    except Exception:
        _cleanup_saved_file(saved_file_path)
        raise

    if pdf_upload and saved_file_path is not None:
        try:
            create_chat_cv_record(
                db=db,
                user_id=current_log_user_id,
                file_path=saved_file_path,
                cv_data=cv_result_holder.get("cv_data"),
            )
        except Exception:
            _cleanup_saved_file(saved_file_path)
            raise

    output_text = extract_n8n_output(n8n_response)

    save_chat_turn(
        db=db,
        conversation_id=session_id,
        current_user_id=current_log_user_id,
        user_message=cleaned_message,
        ai_output=output_text,
        file_name=uploaded_file_name,
        job_id=job_id,
        ai_data=n8n_response,
    )

    return ChatSendResponse(
        session_id=session_id,
        conversation=conversation,
        output=output_text,
        data=n8n_response,
    )

