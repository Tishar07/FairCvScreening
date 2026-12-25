from pydantic import BaseModel, Field
from typing import Any, Optional

class CreateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: str
    phone: str
    jobId: int
    parsed_text: dict[str, Any] = Field(default_factory=dict)
    score: float = 0.0
    status: str = "Pending"
    ai_explanation: Optional[str] = None
    override_reason: Optional[str] = None
    google_access_token: Optional[str] = None
    language: Optional[str] = None

class UpdateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: str
    phone: str
    status: Optional[str] = None
    score: Optional[float] = None
    override_reason: Optional[str] = None
    parsed_text: dict[str, Any] = Field(default_factory=dict)
