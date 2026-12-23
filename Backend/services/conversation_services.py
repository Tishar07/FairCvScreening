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
    file_names: list[str] | None = None,
    extra_user_data: dict[str, Any] | None = None,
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

    if file_names:
        user_meta = {**(user_meta or {}), "file_names": file_names}
        if not file_name:
            file_name = ", ".join(file_names)

    if extra_user_data:
        user_meta = {**(user_meta or {}), **extra_user_data}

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


def _within_turn_window(earlier: Any, later: Any, max_seconds: int = 180) -> bool:
    if earlier is None or later is None:
        return True
    if (earlier.tzinfo is None) != (later.tzinfo is None):
        return True
    delta = (later - earlier).total_seconds()
    return -5 <= delta <= max_seconds


def _ai_rows_match(n8n_ai: Message, backend_ai: Message) -> bool:
    n8n_text = (n8n_ai.content or "").strip()
    backend_text = (backend_ai.content or "").strip()
    if n8n_text == backend_text:
        return True
    if isinstance(backend_ai.data, dict):
        if n8n_ai.id is not None and backend_ai.data.get("id") == n8n_ai.id:
            return True
        data_content = backend_ai.data.get("content")
        if isinstance(data_content, str) and data_content.strip() == n8n_text:
            return True
    return False


def _deduplicate_batch_n8n_messages(
    rows: list[Message],
    user_idx: int,
    backend_ai: Message,
    batch_outputs: list[Any],
    skip_indices: set[int],
) -> None:
    row = rows[user_idx]
    user_text = (row.content or "").strip()
    remaining_outputs = [str(o).strip() for o in batch_outputs if o is not None]
    if not remaining_outputs:
        return

    max_window = max(180, 180 * len(remaining_outputs))

    for prev_idx in range(user_idx - 1, -1, -1):
        if not remaining_outputs:
            break
        if prev_idx in skip_indices:
            continue
        prev_row = rows[prev_idx]
        if prev_row.role in ("user", "ai"):
            break
        if (
            prev_row.created_at is not None
            and row.created_at is not None
            and (prev_row.created_at.tzinfo is None) == (row.created_at.tzinfo is None)
            and (row.created_at - prev_row.created_at).total_seconds() > max_window
        ):
            break
        if (
            prev_row.role == "AI"
            and not prev_row.data
            and not prev_row.file_name
            and _within_turn_window(prev_row.created_at, backend_ai.created_at, max_seconds=max_window)
        ):
            ai_text = (prev_row.content or "").strip()
            if ai_text not in remaining_outputs:
                continue

            for u_idx in range(prev_idx - 1, -1, -1):
                if u_idx in skip_indices:
                    continue
                u_row = rows[u_idx]
                if u_row.role in ("user", "ai"):
                    break
                if (
                    u_row.role == "User"
                    and not u_row.data
                    and not u_row.file_name
                    and _within_turn_window(u_row.created_at, row.created_at, max_seconds=max_window)
                    and (u_row.content or "").strip() == user_text
                ):
                    skip_indices.add(prev_idx)
                    skip_indices.add(u_idx)
                    remaining_outputs.remove(ai_text)
                    break


def _deduplicate_n8n_messages(rows: list[Message]) -> list[Message]:
    """Drop redundant n8n-written ('User'/'AI') rows when a matching backend ('user'/'ai') turn exists."""
    skip_indices: set[int] = set()

    for idx, row in enumerate(rows):
        if row.role != "user":
            continue

        if (
            idx + 1 < len(rows)
            and rows[idx + 1].role == "ai"
            and isinstance(rows[idx + 1].data, dict)
            and isinstance(rows[idx + 1].data.get("batch_outputs"), list)
        ):
            _deduplicate_batch_n8n_messages(
                rows=rows,
                user_idx=idx,
                backend_ai=rows[idx + 1],
                batch_outputs=rows[idx + 1].data["batch_outputs"],
                skip_indices=skip_indices,
            )
            continue

        user_text = (row.content or "").strip()
        matched_user_idx: int | None = None

        for prev_idx in range(idx - 1, -1, -1):
            if prev_idx in skip_indices:
                continue
            prev_row = rows[prev_idx]
            if (
                prev_row.created_at is not None
                and row.created_at is not None
                and (prev_row.created_at.tzinfo is None) == (row.created_at.tzinfo is None)
                and (row.created_at - prev_row.created_at).total_seconds() > 180
            ):
                break
            if (
                prev_row.role == "User"
                and not prev_row.data
                and not prev_row.file_name
                and _within_turn_window(prev_row.created_at, row.created_at)
                and (prev_row.content or "").strip() == user_text
            ):
                matched_user_idx = prev_idx
                break

        if matched_user_idx is None:
            continue

        skip_indices.add(matched_user_idx)

        if idx + 1 < len(rows) and rows[idx + 1].role == "ai":
            backend_ai = rows[idx + 1]
            for prev_idx in range(idx - 1, matched_user_idx, -1):
                if prev_idx in skip_indices:
                    continue
                prev_row = rows[prev_idx]
                if (
                    prev_row.role == "AI"
                    and not prev_row.data
                    and not prev_row.file_name
                    and _within_turn_window(prev_row.created_at, backend_ai.created_at)
                    and _ai_rows_match(prev_row, backend_ai)
                ):
                    skip_indices.add(prev_idx)
                    break

    return [row for idx, row in enumerate(rows) if idx not in skip_indices]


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
    rows = _deduplicate_n8n_messages(rows)

    messages: list[ChatHistoryMessageSchema] = []
    for row in rows:
        raw_role = (row.role or "").lower()
        role = "user" if raw_role in ("user", "human") else "ai"
        job_title = row.data.get("job_title") if isinstance(row.data, dict) else None
        raw_file_names = row.data.get("file_names") if isinstance(row.data, dict) else None
        if isinstance(raw_file_names, list) and raw_file_names:
            file_names = [str(name) for name in raw_file_names if name]
        elif row.file_name:
            file_names = [row.file_name]
        else:
            file_names = []
        messages.append(
            ChatHistoryMessageSchema(
                id=row.id,
                role=role,
                content=row.content or "",
                file_name=row.file_name,
                file_names=file_names,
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


