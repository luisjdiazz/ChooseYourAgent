import json
from collections.abc import AsyncGenerator

import httpx

# --- Endpoint routing for KIE.AI ---

KIE_BASE = "https://api.kie.ai"
LEGACY_URL = "https://kieai.erweima.ai/api/v1/chat/completions"

# DeepSeek models use the legacy kieai.erweima.ai endpoint
LEGACY_MODELS = {"deepseek-chat", "deepseek-reasoner"}

# Claude models use Anthropic-style Messages API
CLAUDE_URL = f"{KIE_BASE}/claude/v1/messages"
CLAUDE_MODELS = {
    "claude-haiku-4-5",
    "claude-sonnet-4-5",
    "claude-sonnet-4-6",
    "claude-opus-4-5",
    "claude-opus-4-6",
}

# Image generation (async task API)
IMAGE_CREATE_URL = f"{KIE_BASE}/api/v1/gpt4o-image/generate"
IMAGE_QUERY_URL = f"{KIE_BASE}/api/v1/gpt4o-image/record-info"  # ?taskId=...


def _get_endpoint(model: str) -> str:
    if model in LEGACY_MODELS:
        return LEGACY_URL
    if model in CLAUDE_MODELS:
        return CLAUDE_URL
    # Gemini, GPT-5-2 etc: api.kie.ai/{model}/v1/chat/completions
    return f"{KIE_BASE}/{model}/v1/chat/completions"


async def stream_chat_completion(
    api_key: str,
    model: str,
    messages: list[dict],
) -> AsyncGenerator[dict, None]:
    if model in CLAUDE_MODELS:
        async for chunk in _stream_claude(api_key, model, messages):
            yield chunk
    else:
        async for chunk in _stream_openai(api_key, model, messages):
            yield chunk


async def _stream_openai(
    api_key: str,
    model: str,
    messages: list[dict],
) -> AsyncGenerator[dict, None]:
    url = _get_endpoint(model)
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "messages": messages,
        "stream": True,
        "stream_options": {"include_usage": True},
    }

    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0)) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as response:
            if response.status_code != 200:
                body = await response.aread()
                try:
                    error_data = json.loads(body)
                    detail = error_data.get("error", {}).get("message", body.decode())
                except Exception:
                    detail = body.decode()
                yield {"error": True, "status": response.status_code, "detail": detail}
                return

            buffer = ""
            got_done = False
            async for raw in response.aiter_bytes():
                text = raw.decode("utf-8", errors="replace")
                buffer += text
                # Handle non-SSE error responses (KIE.AI returns raw JSON on error)
                if not got_done and not buffer.lstrip().startswith("data:"):
                    try:
                        err = json.loads(buffer.strip())
                        if err.get("code") and err.get("code") != 200:
                            yield {"error": True, "detail": err.get("msg", "API error")}
                            return
                    except (json.JSONDecodeError, ValueError):
                        pass
                while "\n" in buffer:
                    line, buffer = buffer.split("\n", 1)
                    line = line.strip()
                    if not line:
                        continue
                    if line == "data: [DONE]":
                        got_done = True
                        yield {"done": True}
                        return
                    if line.startswith("data: "):
                        try:
                            data = json.loads(line[6:])
                            if data.get("code") and data.get("code") != 200:
                                yield {"error": True, "detail": data.get("msg", "API error")}
                                return
                            choices = data.get("choices", [])
                            delta = choices[0].get("delta", {}) if choices else {}
                            content = delta.get("content")
                            if content:
                                yield {"token": content}
                            usage = data.get("usage")
                            if usage:
                                yield {"usage": usage}
                        except json.JSONDecodeError:
                            continue

            if not got_done:
                yield {"done": True}


async def _stream_claude(
    api_key: str,
    model: str,
    messages: list[dict],
) -> AsyncGenerator[dict, None]:
    """Stream from KIE.AI Claude endpoint using Anthropic Messages API format."""
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
    }

    # Separate system prompt from messages (Anthropic format)
    system_text = None
    chat_messages = []
    for msg in messages:
        if msg["role"] == "system":
            system_text = msg["content"]
        else:
            chat_messages.append({"role": msg["role"], "content": msg["content"]})

    payload: dict = {
        "model": model,
        "max_tokens": 8192,
        "messages": chat_messages,
        "stream": True,
    }
    if system_text:
        payload["system"] = system_text

    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0)) as client:
        async with client.stream("POST", CLAUDE_URL, json=payload, headers=headers) as response:
            if response.status_code != 200:
                body = await response.aread()
                try:
                    error_data = json.loads(body)
                    detail = error_data.get("msg") or error_data.get("error", {}).get("message", body.decode())
                except Exception:
                    detail = body.decode()
                yield {"error": True, "status": response.status_code, "detail": detail}
                return

            buffer = ""
            got_done = False
            async for raw in response.aiter_bytes():
                text = raw.decode("utf-8", errors="replace")
                buffer += text
                # Handle non-SSE error response
                if not got_done and not buffer.lstrip().startswith(("data:", "event:")):
                    try:
                        err = json.loads(buffer.strip())
                        if err.get("code") and err.get("code") != 200:
                            yield {"error": True, "detail": err.get("msg", "API error")}
                            return
                    except (json.JSONDecodeError, ValueError):
                        pass
                while "\n" in buffer:
                    line, buffer = buffer.split("\n", 1)
                    line = line.strip()
                    if not line or line.startswith("event:"):
                        continue
                    if line.startswith("data: "):
                        try:
                            data = json.loads(line[6:])
                        except json.JSONDecodeError:
                            continue

                        event_type = data.get("type", "")

                        if data.get("code") and data.get("code") != 200:
                            yield {"error": True, "detail": data.get("msg", "API error")}
                            return

                        if event_type == "content_block_delta":
                            delta = data.get("delta", {})
                            txt = delta.get("text", "")
                            if txt:
                                yield {"token": txt}

                        elif event_type == "message_delta":
                            usage = data.get("usage")
                            if usage:
                                total = usage.get("output_tokens", 0)
                                yield {"usage": {"total_tokens": total}}

                        elif event_type == "message_stop":
                            got_done = True
                            yield {"done": True}
                            return

            if not got_done:
                yield {"done": True}


# --- Image generation (async task-based) ---


async def generate_image(api_key: str, prompt: str, size: str = "1:1") -> dict:
    """Submit an image generation task. Returns {"taskId": "..."}."""
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as client:
        resp = await client.post(
            IMAGE_CREATE_URL,
            json={"prompt": prompt, "size": size},
            headers=headers,
        )
        data = resp.json()
        if data.get("code") != 200:
            return {"error": True, "detail": data.get("msg", "Image generation failed")}
        return data.get("data", {})


async def query_image_task(api_key: str, task_id: str) -> dict:
    """Poll image task status. Returns status and image URL when done.

    successFlag: 0=generating, 1=success, 2=failed
    On success: data.response.resultUrls = ["https://..."]
    """
    headers = {"Authorization": f"Bearer {api_key}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as client:
        resp = await client.get(
            IMAGE_QUERY_URL,
            params={"taskId": task_id},
            headers=headers,
        )
        return resp.json()
