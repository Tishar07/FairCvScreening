from typing import Optional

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
from services.chat_services import extract_n8n_output, send_chat_to_n8n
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

    try:
        n8n_response = await send_chat_to_n8n(
            message=cleaned_message,
            job_id=job_id,
            current_log_user_id=current_log_user_id,
            session_id=session_id,
            file=file,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )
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

