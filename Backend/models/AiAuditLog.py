from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB

from core.database import Base


class AiAuditLog(Base):
    __tablename__ = "ai_audit_logs"

    id = Column(Integer, primary_key=True)

    # WHO: actor identity (AI agent, human recruiter, or system)
    actor_type = Column(String, nullable=False)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_name = Column(String, nullable=True)

    # WHAT: action & target entity references
    action = Column(String, nullable=False)
    event_category = Column(String, nullable=False)
    entity_type = Column(String, nullable=False)
    application_id = Column(Integer, ForeignKey("applications.id"), nullable=True)
    applicant_id = Column(Integer, ForeignKey("applicants.id"), nullable=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=True)

    # WHAT INFORMATION WAS USED & WHAT RESULT WAS PRODUCED
    information_used = Column(JSONB, nullable=True)
    result_produced = Column(JSONB, nullable=True)
    score_before = Column(Float, nullable=True)
    score_after = Column(Float, nullable=True)
    status_before = Column(String, nullable=True)
    status_after = Column(String, nullable=True)
    ai_score = Column(Float, nullable=True)
    ai_status = Column(String, nullable=True)
    is_human_override = Column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    # WHY: explanation, XAI rationale, or human override justification
    reason = Column(Text, nullable=True)

    # TRACEABILITY METADATA
    source = Column(
        String, nullable=False, default="backend_api", server_default="backend_api"
    )
    model_name = Column(String, nullable=True)
    workflow_execution_id = Column(String, nullable=True)

    # OWNERSHIP & WHEN
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")
