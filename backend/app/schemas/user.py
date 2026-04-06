from pydantic import BaseModel


class UserUpdate(BaseModel):
    name: str | None = None
    kie_api_key: str | None = None
