from typing import Optional

from pydantic import BaseModel, model_validator


class GoogleLoginRequest(BaseModel):
    token: Optional[str] = None
    access_token: Optional[str] = None

    @model_validator(mode="after")
    def validate_at_least_one_token(self):
        if not self.token and not self.access_token:
            raise ValueError("Either token or access_token is required")
        return self
