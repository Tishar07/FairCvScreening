from typing import Any
from pydantic import BaseModel, ConfigDict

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


class ChatSendResponse(BaseModel):
    session_id: int
    conversation: ConversationSchema
    output: str
    data: Any = None
