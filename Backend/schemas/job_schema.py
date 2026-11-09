from pydantic import BaseModel
from typing import List

class CreateJobRequest(BaseModel):
    title: str
    description: str
    location: str
    level: str
    numOpenings: int
    experienceRequired: float
    department: str
    status: str
    skillsId: List[int]