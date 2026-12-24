from pydantic import BaseModel, Field
from typing import List, Literal, Optional
from schemas.job_skill_schema import SkillJobSchema


class CreateJobRequest(BaseModel):
    title: str
    description: str
    location: str
    level: str
    numOpenings: int
    experienceRequired: float
    education: Optional[str] = None
    departmentId: int
    status: str
    skillsId: List[SkillJobSchema]


class ParseJobTextRequest(BaseModel):
    text: str = Field(..., min_length=1)


class ExtractedJobSkill(BaseModel):
    name: str = Field(..., description="Concise skill name, e.g. Python, React, PostgreSQL")
    importance: Literal["Required", "Preferred", "Nice to have"] = Field(
        default="Required",
        description="Required if mandatory/must-have, Preferred if desired/plus, Nice to have if bonus/optional",
    )


class StructuredJobExtraction(BaseModel):
    title: Optional[str] = Field(None, description="Job title")
    description: Optional[str] = Field(None, description="Clean job description and responsibilities")
    departmentName: Optional[str] = Field(None, description="Department name if mentioned or matched")
    location: Optional[str] = Field(None, description="Job location, e.g. Remote, Hybrid, City")
    level: Optional[Literal["Senior", "Mid", "Junior", "Internship"]] = Field(
        None,
        description="Seniority level mapped to Senior, Mid, Junior, or Internship",
    )
    numOpenings: Optional[int] = Field(None, description="Number of openings if mentioned")
    experienceRequired: Optional[float] = Field(
        None,
        description="Minimum years of experience required as a number",
    )
    education: Optional[str] = Field(
        None,
        description="Minimum or preferred education requirement, e.g. Bachelor's Degree in Computer Science",
    )
    skills: List[ExtractedJobSkill] = Field(
        default_factory=list,
        description="Technical and professional skills required or preferred for the role",
    )