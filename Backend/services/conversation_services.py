from typing import Any

from google import genai
from sqlalchemy import func
from sqlalchemy.orm import Session

from core.config import settings
from models import Conversation, Job, Message
from schemas.conversation_schema import (
    ChatHistoryMessageSchema,
    ConversationListResponse,
    ConversationMessagesResponse,
    ConversationSchema,
)


def _fallback_title(message: str) -> str:
    words = (message or "").strip().split()
    if not words:
        return "New Conversation"
    title = " ".join(words[:6])
    return title[:80]


def create_Title(message: str) -> str:
    cleaned = (message or "").strip()
    if not cleaned:
        return "New Conversation"

    try:
        gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = f"""
        Generate a short title for this conversation based on the user's message.

        Rules:
        - Maximum 6 words
        - Keep it concise and descriptive
        - Do not use quotation marks
        - Return only the title

        User message:
        {cleaned}
    """
        response = gemini_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        title = (response.text or "").strip().strip('"').strip("'")
        return title or _fallback_title(cleaned)
    except Exception:
        return _fallback_title(cleaned)


def create_conversation(
    db: Session,
    current_user_id: int,
    message: str,
) -> ConversationSchema:
    title = create_Title(message)
    new_conversation = Conversation(created_by=current_user_id, title=title)
    db.add(new_conversation)
    db.commit()
    db.refresh(new_conversation)

    return ConversationSchema.model_validate(new_conversation)


def get_conversation_by_id(
    db: Session,
    conversation_id: int,
    current_user_id: int,
) -> Conversation | None:
    return (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.created_by == current_user_id,
            Conversation.deleted == False,
        )
        .first()
    )


def get_user_conversations(
    db: Session,
    current_user_id: int,
    page: int = 1,
    page_size: int = 15,
) -> ConversationListResponse:
    base_filter = (
        Conversation.created_by == current_user_id,
        Conversation.deleted == False,
    )

    total = db.query(func.count(Conversation.id)).filter(*base_filter).scalar() or 0
    offset = (page - 1) * page_size

    rows = (
        db.query(Conversation)
        .filter(*base_filter)
        .order_by(Conversation.created_at.desc(), Conversation.id.desc())
        .offset(offset)
        .limit(page_size)
        .all()
    )

    conversations = [ConversationSchema.model_validate(row) for row in rows]
    has_more = (offset + len(conversations)) < total

    return ConversationListResponse(
        conversations=conversations,
        total=total,
        page=page,
        page_size=page_size,
        has_more=has_more,
    )


def save_chat_turn(
    db: Session,
    conversation_id: int,
    current_user_id: int,
    user_message: str,
    ai_output: str,
    file_name: str | None = None,
    job_id: int | None = None,
    ai_data: Any = None,
) -> tuple[Message, Message]:
    job_title: str | None = None
    if job_id is not None:
        job = (
            db.query(Job)
            .filter(Job.id == job_id, Job.deleted == False)
            .first()
        )
        if job is not None:
            job_title = job.title

    user_meta: dict[str, Any] | None = None
    if job_id is not None or job_title is not None:
        user_meta = {"job_id": job_id, "job_title": job_title}

    user_row = Message(
        conversation_id=conversation_id,
        role="user",
        content=user_message or None,
        flag=False,
        file_name=file_name,
        message_type="file" if file_name else "text",
        data=user_meta,
        created_by=current_user_id,
    )

    normalized_ai_data = ai_data if isinstance(ai_data, (dict, list)) else (
        {"output": ai_output} if ai_output else None
    )

    ai_row = Message(
        conversation_id=conversation_id,
        role="ai",
        content=ai_output,
        flag=False,
        file_name=None,
        message_type="text",
        data=normalized_ai_data,
        created_by=current_user_id,
    )

    db.add(user_row)
    db.add(ai_row)
    db.commit()
    db.refresh(user_row)
    db.refresh(ai_row)

    return user_row, ai_row


def get_conversation_messages(
    db: Session,
    conversation_id: int,
    current_user_id: int,
) -> ConversationMessagesResponse | None:
    conversation = get_conversation_by_id(db, conversation_id, current_user_id)
    if not conversation:
        return None

    rows = (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation_id,
            Message.deleted == False,
        )
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )

    messages: list[ChatHistoryMessageSchema] = []
    for row in rows:
        raw_role = (row.role or "").lower()
        role = "user" if raw_role in ("user", "human") else "ai"
        job_title = row.data.get("job_title") if isinstance(row.data, dict) else None
        messages.append(
            ChatHistoryMessageSchema(
                id=row.id,
                role=role,
                content=row.content or "",
                file_name=row.file_name,
                message_type=row.message_type,
                job_title=job_title,
                data=row.data,
                created_at=row.created_at,
            )
        )

    return ConversationMessagesResponse(
        conversation=ConversationSchema.model_validate(conversation),
        messages=messages,
    )


def delete_conversation(
    db: Session,
    conversation_id: int,
    current_user_id: int,
) -> bool:
    conversation = get_conversation_by_id(db, conversation_id, current_user_id)
    if not conversation:
        return False

    conversation.deleted = True
    (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation_id,
            Message.deleted == False,
        )
        .update({"deleted": True}, synchronize_session=False)
    )
    db.commit()
    return True


