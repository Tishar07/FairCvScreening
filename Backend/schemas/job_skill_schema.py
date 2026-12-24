from typing import Literal
from pydantic import BaseModel, model_validator

IMPORTANCE_WEIGHTS = {
    "Required": 5,
    "Preferred": 3,
    "Nice to have": 2,
}


class SkillJobSchema(BaseModel):
    name: str
    id: int
    weight: int
    importance: Literal["Required", "Preferred", "Nice to have"]

    @model_validator(mode="after")
    def sync_weight_with_importance(self):
        self.weight = IMPORTANCE_WEIGHTS[self.importance]
        return self