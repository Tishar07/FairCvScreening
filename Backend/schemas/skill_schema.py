from pydantic import BaseModel


class CreateSkillRequest(BaseModel):
    name: str
