from pydantic import BaseModel,EmailStr,Field
from typing import Any

class CreateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: EmailStr
    phone: str
    jobId: int
    parsed_text: dict[str, Any]
    score: float
    status: str

class UpdateApplicantRequest(BaseModel):
    firstName: str
    lastName: str
    email: EmailStr
    phone: str
    parsed_text: dict[str, Any] = Field(default_factory=dict)
