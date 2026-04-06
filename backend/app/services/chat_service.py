import json
from collections.abc import AsyncGenerator
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.conversation import Conversation
from app.models.message import Message
from app.services.crypto_service import decrypt_api_key
from app.services.kie_client import stream_chat_completion


async def send_message(
    db: AsyncSession,
    user_id: str,
    kie_api_key_encrypted: str | None,
    conversation_id: str,
    message_text: str,
    model_override: str | None = None,
) -> AsyncGenerator[str, None]:
    # Verify conversation belongs to user
    result = await db.execute(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .options(selectinload(Conversation.messages))
    )
    conv = result.scalar_one_or_none()
    if not conv:
        yield f"data: {json.dumps({'error': True, 'detail': 'Conversation not found'})}\n\n"
        return

    if not kie_api_key_encrypted:
        yield f"data: {json.dumps({'error': True, 'detail': 'API key not configured. Go to Settings to add your KIE.AI API key.'})}\n\n"
        return

    api_key = decrypt_api_key(kie_api_key_encrypted)
    model = model_override or conv.model

    # Save user message
    user_msg = Message(conversation_id=conv.id, role="user", content=message_text)
    db.add(user_msg)
    await db.flush()

    # Build messages array for API
    api_messages = []
    if conv.system_prompt:
        api_messages.append({"role": "system", "content": conv.system_prompt})
    for msg in conv.messages:
        api_messages.append({"role": msg.role, "content": msg.content})
    # Always include the current user message (may not be in conv.messages yet)
    if not api_messages or api_messages[-1].get("content") != message_text:
        api_messages.append({"role": "user", "content": message_text})

    # Update conversation model and timestamp
    conv.model = model
    conv.updated_at = datetime.now(timezone.utc)
    db.add(conv)
    await db.flush()

    # Stream from KIE.AI
    full_response = ""
    total_tokens = None

    try:
        async for chunk in stream_chat_completion(api_key, model, api_messages):
            if chunk.get("error"):
                yield f"data: {json.dumps(chunk)}\n\n"
                return
            if chunk.get("token"):
                full_response += chunk["token"]
                yield f"data: {json.dumps({'token': chunk['token']})}\n\n"
            if chunk.get("usage"):
                total_tokens = chunk["usage"].get("total_tokens")
            if chunk.get("done"):
                break
    except Exception as e:
        yield f"data: {json.dumps({'error': True, 'detail': str(e)})}\n\n"
        return

    # Save assistant message
    if full_response:
        assistant_msg = Message(
            conversation_id=conv.id,
            role="assistant",
            content=full_response,
            model=model,
            tokens_used=total_tokens,
        )
        db.add(assistant_msg)
        await db.flush()

        # Auto-generate title after first exchange (2 messages = 1 user + 1 assistant)
        msg_count = len(conv.messages)
        if msg_count == 2 and conv.title == "New Chat":
            title = message_text[:80]
            if len(message_text) > 80:
                title += "..."
            conv.title = title
            db.add(conv)

        yield f"data: {json.dumps({'done': True, 'message_id': assistant_msg.id, 'tokens_used': total_tokens})}\n\n"
    else:
        yield f"data: {json.dumps({'done': True, 'message_id': None})}\n\n"
