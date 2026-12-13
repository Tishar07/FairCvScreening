from sqlalchemy import Column, Integer, String
from sqlalchemy.dialects.postgresql import JSONB

from core.database import Base


class N8nChatHistory(Base):
    __tablename__ = "n8n_chat_histories"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(255), nullable=False)
    message = Column(JSONB, nullable=False)