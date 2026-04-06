from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.user import User
from app.schemas.auth import UserInfo
from app.schemas.user import UserUpdate
from app.services.crypto_service import encrypt_api_key

router = APIRouter(prefix="/users", tags=["users"])


@router.patch("/me", response_model=UserInfo)
async def update_profile(
    data: UserUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if data.name is not None:
        user.name = data.name
    if data.kie_api_key is not None:
        if data.kie_api_key == "":
            user.kie_api_key_encrypted = None
        else:
            user.kie_api_key_encrypted = encrypt_api_key(data.kie_api_key)
    db.add(user)

    return UserInfo(
        id=user.id,
        email=user.email,
        name=user.name,
        has_api_key=user.kie_api_key_encrypted is not None,
    )
