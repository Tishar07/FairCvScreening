from pydantic import BaseModel

class SkillJobSchema(BaseModel):
    name: str
    id: int
    weight: int
    importance: str