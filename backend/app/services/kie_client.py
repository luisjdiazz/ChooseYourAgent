import json
from collections.abc import AsyncGenerator

import httpx

KIE_API_URL = "https://kieai.erweima.ai/api/v1/chat/completions"


async def stream_chat_completion(
    api_key: str,
    model: str,
    messages: list[dict],
) -> AsyncGenerator[dict, None]:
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
        async with client.stream("POST", KIE_API_URL, json=payload, headers=headers) as response:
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
            async for chunk in response.aiter_text():
                buffer += chunk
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
                            choice = data.get("choices", [{}])[0]
                            delta = choice.get("delta", {})
                            content = delta.get("content")
                            if content:
                                yield {"token": content}
                            usage = data.get("usage")
                            if usage:
                                yield {"usage": usage}
                        except json.JSONDecodeError:
                            continue

            # Always send done signal even if stream ended without [DONE]
            if not got_done:
                yield {"done": True}
