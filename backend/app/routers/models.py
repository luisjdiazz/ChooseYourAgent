from fastapi import APIRouter

router = APIRouter(prefix="/models", tags=["models"])

MODELS = [
    # OpenAI
    {"id": "gpt-4.1", "name": "GPT-4.1", "provider": "OpenAI"},
    {"id": "gpt-4.1-mini", "name": "GPT-4.1 Mini", "provider": "OpenAI"},
    {"id": "gpt-4.1-nano", "name": "GPT-4.1 Nano", "provider": "OpenAI"},
    {"id": "gpt-4o", "name": "GPT-4o", "provider": "OpenAI"},
    {"id": "gpt-4o-mini", "name": "GPT-4o Mini", "provider": "OpenAI"},
    {"id": "o4-mini", "name": "o4-mini", "provider": "OpenAI"},
    {"id": "o3", "name": "o3", "provider": "OpenAI"},
    {"id": "o3-mini", "name": "o3-mini", "provider": "OpenAI"},
    {"id": "codex-mini", "name": "Codex Mini", "provider": "OpenAI"},
    # Anthropic
    {"id": "claude-opus-4-20250514", "name": "Claude Opus 4", "provider": "Anthropic"},
    {"id": "claude-sonnet-4-20250514", "name": "Claude Sonnet 4", "provider": "Anthropic"},
    {"id": "claude-3-5-haiku-20241022", "name": "Claude 3.5 Haiku", "provider": "Anthropic"},
    # Google
    {"id": "gemini-2.5-pro", "name": "Gemini 2.5 Pro", "provider": "Google"},
    {"id": "gemini-2.5-flash", "name": "Gemini 2.5 Flash", "provider": "Google"},
    {"id": "gemini-2.0-flash", "name": "Gemini 2.0 Flash", "provider": "Google"},
    # DeepSeek
    {"id": "deepseek-chat", "name": "DeepSeek V3", "provider": "DeepSeek"},
    {"id": "deepseek-reasoner", "name": "DeepSeek R1", "provider": "DeepSeek"},
]


@router.get("")
async def list_models():
    return {"models": MODELS}
