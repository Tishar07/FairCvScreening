from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB

from core.database import Base


class ChatCV(Base):
    __tablename__ = "chatCV"

    id = Column(Integer, primary_key=True)
    cvData = Column(JSONB, nullable=True)
    filePath = Column(String, nullable=False)
    drive_file_id = Column(String, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")
