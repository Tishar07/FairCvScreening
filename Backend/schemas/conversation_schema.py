from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class CreateConversationRequest(BaseModel):
    message: str = ""


class ConversationSchema(BaseModel):
    id: int
    title: str
    created_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ConversationListResponse(BaseModel):
    conversations: List[ConversationSchema]
    total: int
    page: int
    page_size: int
    has_more: bool


class ChatHistoryMessageSchema(BaseModel):
    id: int
    role: str
    content: str
    file_name: Optional[str] = None
    file_names: List[str] = Field(default_factory=list)
    message_type: Optional[str] = None
    job_title: Optional[str] = None
    data: Any = None
    created_at: Optional[datetime] = None


class ConversationMessagesResponse(BaseModel):
    conversation: ConversationSchema
    messages: List[ChatHistoryMessageSchema]
