from pydantic import BaseModel
from typing import List
from schemas.job_skill_schema import SkillJobSchema 
class CreateJobRequest(BaseModel):
    title: str
    description: str
    location: str
    level: str
    numOpenings: int
    experienceRequired: float
    departmentId: int
    status: str
    skillsId: List[SkillJobSchema]