from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field

from schemas.conversation_schema import ConversationSchema


class ChatResponse(BaseModel):
    ConversationId: int
    title: str
    role: str
    content: str | None
    file_name: str | None
    message_type: str | None
    data: dict | list | None

    model_config = ConfigDict(from_attributes=True)


class ChatRequest(BaseModel):
    message: str | None = None


class ChatFileScanResult(BaseModel):
    file_name: str
    status: str
    chat_cv_id: Optional[int] = None
    cv_data: Any = None
    output: Optional[str] = None
    error: Optional[str] = None


class ChatSendResponse(BaseModel):
    session_id: int
    conversation: ConversationSchema
    output: str
    data: Any = None
    chat_cv_ids: list[int] = Field(default_factory=list)
    results: list[ChatFileScanResult] = Field(default_factory=list)
    drive_upload: Optional[dict[str, Any]] = None
    language: Optional[str] = None
    language_name: Optional[str] = None
