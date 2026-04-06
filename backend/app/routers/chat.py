from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.user import User
from app.schemas.chat import ChatRequest
from app.services.chat_service import send_message
from app.services.crypto_service import decrypt_api_key
from app.services.kie_client import generate_image, query_image_task

router = APIRouter(tags=["chat"])


@router.post("/conversations/{conversation_id}/messages")
async def chat(
    conversation_id: str,
    data: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return StreamingResponse(
        send_message(
            db=db,
            user_id=user.id,
            kie_api_key_encrypted=user.kie_api_key_encrypted,
            conversation_id=conversation_id,
            message_text=data.message,
            model_override=data.model,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# --- Image generation ---


class ImageRequest(BaseModel):
    prompt: str
    size: str = "1:1"


@router.post("/images/generate")
async def create_image(
    data: ImageRequest,
    user: User = Depends(get_current_user),
):
    if not user.kie_api_key_encrypted:
        return {"error": True, "detail": "API key not configured"}
    api_key = decrypt_api_key(user.kie_api_key_encrypted)
    result = await generate_image(api_key, data.prompt, data.size)
    return result


@router.get("/images/{task_id}")
async def get_image_status(
    task_id: str,
    user: User = Depends(get_current_user),
):
    if not user.kie_api_key_encrypted:
        return {"error": True, "detail": "API key not configured"}
    api_key = decrypt_api_key(user.kie_api_key_encrypted)
    result = await query_image_task(api_key, task_id)
    return result
