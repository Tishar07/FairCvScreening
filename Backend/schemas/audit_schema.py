from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


class AuditWhoSchema(BaseModel):
    actor_type: str
    actor_id: Optional[int] = None
    actor_name: Optional[str] = None


class AuditWhatSchema(BaseModel):
    action: str
    event_category: str
    entity_type: str
    application_id: Optional[int] = None
    applicant_id: Optional[int] = None
    applicant_name: Optional[str] = None
    job_id: Optional[int] = None
    job_title: Optional[str] = None
    conversation_id: Optional[int] = None
    source: str
    model_name: Optional[str] = None
    workflow_execution_id: Optional[str] = None


class AuditLogItemSchema(BaseModel):
    id: int
    who: AuditWhoSchema
    what: AuditWhatSchema
    when: datetime
    information_used: Optional[dict[str, Any]] = None
    result_produced: Optional[dict[str, Any]] = None
    score_before: Optional[float] = None
    score_after: Optional[float] = None
    status_before: Optional[str] = None
    status_after: Optional[str] = None
    ai_score: Optional[float] = None
    ai_status: Optional[str] = None
    is_human_override: bool = False
    why: Optional[str] = None
    original_english_why: Optional[str] = None


class AuditSummaryCountsSchema(BaseModel):
    total: int
    ai_outputs: int
    human_interventions: int
    human_overrides: int
    safety_blocks: int
    application_lifecycle: int


class AuditLogListResponse(BaseModel):
    items: list[AuditLogItemSchema]
    summary: AuditSummaryCountsSchema
    has_more: bool
    next_skip: int
    total: int
    language: Optional[str] = None
    language_name: Optional[str] = None


class ApplicationAuditTrailResponse(BaseModel):
    application_id: int
    items: list[AuditLogItemSchema]
    total: int
    language: Optional[str] = None
    language_name: Optional[str] = None


class CounterfactualProbeRequest(BaseModel):
    job_id: Optional[int] = None
    include_live_n8n: bool = False
    skills: list[str] = Field(default_factory=lambda: ["Python", "FastAPI", "PostgreSQL"])
