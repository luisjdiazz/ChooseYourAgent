from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.user import User
from app.schemas.chat import ChatRequest
from app.services.chat_service import send_message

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
