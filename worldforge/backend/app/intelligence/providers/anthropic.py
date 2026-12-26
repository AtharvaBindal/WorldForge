"""Anthropic Messages API adapter."""

from __future__ import annotations

import json
import time

import httpx

from app.intelligence.providers.base import (
    AIProviderAdapter,
    AIProviderError,
    AIProviderErrorKind,
    AIRequest,
    AIResponse,
    ModelCapabilities,
    wrap_untrusted_story_content,
)

ANTHROPIC_MODELS = [
    ModelCapabilities("claude-3-5-haiku-latest", 200000, False, True, 0.80, 4.00, False, 2),
    ModelCapabilities("claude-3-7-sonnet-latest", 200000, False, True, 3.00, 15.00, False, 3),
]


class AnthropicAdapter(AIProviderAdapter):
    provider_name = "anthropic"
    is_local = False

    def __init__(self, api_key: str, default_model: str = "claude-3-5-haiku-latest"):
        self.api_key = api_key
        self.default_model = default_model

    async def health_check(self) -> bool:
        return bool(self.api_key)

    async def list_models(self) -> list[ModelCapabilities]:
        return list(ANTHROPIC_MODELS)

    async def generate(self, request: AIRequest) -> AIResponse:
        if not self.api_key:
            raise AIProviderError("Missing Anthropic API key.", AIProviderErrorKind.AUTH_FAILED, self.provider_name)

        model = request.model or self.default_model
        user_parts = []
        if request.prior_context.strip():
            user_parts.append(f"Relevant prior context:\n{request.prior_context.strip()}")
        user_parts.append(wrap_untrusted_story_content(request.untrusted_content))

        payload = {
            "model": model,
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
            "system": request.system_prompt,
            "messages": [{"role": "user", "content": "\n\n".join(user_parts)}],
        }
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=float(request.timeout_seconds)) as client:
                res = await client.post("https://api.anthropic.com/v1/messages", json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise AIProviderError("Anthropic request timed out.", AIProviderErrorKind.TIMEOUT, self.provider_name) from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Anthropic connection failed: {exc}", AIProviderErrorKind.UNAVAILABLE, self.provider_name) from exc

        if res.status_code in (401, 403):
            raise AIProviderError("Anthropic auth failed.", AIProviderErrorKind.AUTH_FAILED, self.provider_name)
        if res.status_code == 429:
            raise AIProviderError("Anthropic rate limit reached.", AIProviderErrorKind.RATE_LIMITED, self.provider_name, 60.0)
        if res.status_code >= 400:
            raise AIProviderError(f"Anthropic HTTP {res.status_code}: {res.text[:220]}", AIProviderErrorKind.UNAVAILABLE, self.provider_name)

        data = res.json()
        raw_text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
        parsed = None
        if request.json_schema is not None:
            cleaned = raw_text.strip()
            if cleaned.startswith("```"):
                cleaned = cleaned.strip("`").replace("json\n", "", 1).strip()
            try:
                parsed = json.loads(cleaned)
            except json.JSONDecodeError as exc:
                raise AIProviderError("Anthropic returned invalid JSON.", AIProviderErrorKind.INVALID_SCHEMA, self.provider_name) from exc

        usage = data.get("usage", {})
        in_tok = usage.get("input_tokens")
        out_tok = usage.get("output_tokens")
        caps = next((m for m in ANTHROPIC_MODELS if m.model_id == model), None)
        est_cost = None
        if caps and in_tok is not None and out_tok is not None:
            est_cost = round(
                (in_tok / 1_000_000) * (caps.input_cost_per_1m_usd or 0)
                + (out_tok / 1_000_000) * (caps.output_cost_per_1m_usd or 0),
                6,
            )

        return AIResponse(
            provider=self.provider_name,
            model=model,
            execution_location="cloud",
            raw_text=raw_text,
            parsed_json=parsed,
            input_tokens=in_tok,
            output_tokens=out_tok,
            estimated_cost_usd=est_cost,
            cost_is_reported=False,
            latency_ms=int((time.perf_counter() - t0) * 1000),
        )
