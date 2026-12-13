from pydantic import BaseModel, Field
from typing import Any, Optional

class CreateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: str
    phone: str
    jobId: int
    parsed_text: dict[str, Any]
    score: float
    status: str

class UpdateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: str
    phone: str
    status: Optional[str] = None
    parsed_text: dict[str, Any] = Field(default_factory=dict)
