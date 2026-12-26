"""OpenAI-compatible cloud adapter (supports OpenAI, OpenRouter, and compatible APIs)."""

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

DEFAULT_MODELS: dict[str, list[ModelCapabilities]] = {
    "openai": [
        ModelCapabilities("gpt-4o-mini", 128000, True, True, 0.15, 0.60, False, 2),
        ModelCapabilities("gpt-4o", 128000, True, True, 2.50, 10.00, False, 3),
    ],
    "openrouter": [
        ModelCapabilities("openai/gpt-4o-mini", 128000, True, True, 0.15, 0.60, False, 2),
        ModelCapabilities("google/gemini-2.0-flash-001", 1000000, True, True, 0.10, 0.40, False, 2),
        ModelCapabilities("anthropic/claude-3.5-sonnet", 200000, False, True, 3.00, 15.00, False, 3),
    ],
}


class OpenAICompatAdapter(AIProviderAdapter):
    is_local = False

    def __init__(
        self,
        provider_name: str,
        api_key: str,
        base_url: str | None = None,
        default_model: str = "",
    ):
        self.provider_name = provider_name
        self.api_key = api_key
        if base_url:
            self.base_url = base_url.rstrip("/")
        elif provider_name == "openrouter":
            self.base_url = "https://openrouter.ai/api/v1"
        else:
            self.base_url = "https://api.openai.com/v1"
        self.default_model = default_model or (
            DEFAULT_MODELS.get(provider_name, DEFAULT_MODELS["openai"])[0].model_id
        )

    async def health_check(self) -> bool:
        return bool(self.api_key)

    async def list_models(self) -> list[ModelCapabilities]:
        return list(DEFAULT_MODELS.get(self.provider_name, DEFAULT_MODELS["openai"]))

    async def generate(self, request: AIRequest) -> AIResponse:
        if not self.api_key:
            raise AIProviderError(
                f"Missing API key for provider '{self.provider_name}'.",
                kind=AIProviderErrorKind.AUTH_FAILED,
                provider=self.provider_name,
            )

        model = request.model or self.default_model
        user_parts: list[str] = []
        if request.prior_context.strip():
            user_parts.append(f"Relevant prior context:\n{request.prior_context.strip()}")
        user_parts.append(wrap_untrusted_story_content(request.untrusted_content))

        payload: dict = {
            "model": model,
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": "\n\n".join(user_parts)},
            ],
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
        }
        if request.json_schema is not None:
            payload["response_format"] = {"type": "json_object"}

        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=float(request.timeout_seconds)) as client:
                res = await client.post(f"{self.base_url}/chat/completions", json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise AIProviderError(
                f"{self.provider_name} timed out after {request.timeout_seconds}s.",
                kind=AIProviderErrorKind.TIMEOUT,
                provider=self.provider_name,
            ) from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(
                f"{self.provider_name} connection failed: {exc}",
                kind=AIProviderErrorKind.UNAVAILABLE,
                provider=self.provider_name,
            ) from exc

        if res.status_code in (401, 403):
            raise AIProviderError(
                f"{self.provider_name} authentication failed ({res.status_code}).",
                kind=AIProviderErrorKind.AUTH_FAILED,
                provider=self.provider_name,
            )
        if res.status_code == 429:
            retry_after = res.headers.get("retry-after")
            delay = float(retry_after) if retry_after and retry_after.replace(".", "", 1).isdigit() else 60.0
            raise AIProviderError(
                f"{self.provider_name} rate limit reached.",
                kind=AIProviderErrorKind.RATE_LIMITED,
                provider=self.provider_name,
                retry_after_seconds=delay,
            )
        if res.status_code == 404:
            raise AIProviderError(
                f"Model '{model}' unavailable on {self.provider_name}.",
                kind=AIProviderErrorKind.MODEL_NOT_FOUND,
                provider=self.provider_name,
            )
        if res.status_code >= 400:
            raise AIProviderError(
                f"{self.provider_name} HTTP {res.status_code}: {res.text[:220]}",
                kind=AIProviderErrorKind.UNAVAILABLE,
                provider=self.provider_name,
            )

        data = res.json()
        raw_text = str(data.get("choices", [{}])[0].get("message", {}).get("content", ""))
        usage = data.get("usage", {})
        in_tok = usage.get("prompt_tokens")
        out_tok = usage.get("completion_tokens")

        parsed = None
        if request.json_schema is not None:
            try:
                parsed = json.loads(raw_text)
            except json.JSONDecodeError as exc:
                raise AIProviderError(
                    f"{self.provider_name} returned invalid JSON.",
                    kind=AIProviderErrorKind.INVALID_SCHEMA,
                    provider=self.provider_name,
                ) from exc

        caps = next((m for m in DEFAULT_MODELS.get(self.provider_name, []) if m.model_id == model), None)
        est_cost = None
        if caps and in_tok is not None and out_tok is not None and caps.input_cost_per_1m_usd is not None:
            est_cost = round(
                (in_tok / 1_000_000) * caps.input_cost_per_1m_usd
                + (out_tok / 1_000_000) * (caps.output_cost_per_1m_usd or 0.0),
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
