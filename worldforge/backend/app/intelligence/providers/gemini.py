"""Google Gemini REST API adapter."""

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

GEMINI_MODELS = [
    ModelCapabilities("gemini-2.0-flash", 1000000, True, True, 0.10, 0.40, False, 2),
    ModelCapabilities("gemini-2.5-pro", 1000000, True, True, 1.25, 10.00, False, 3),
]


class GeminiAdapter(AIProviderAdapter):
    provider_name = "gemini"
    is_local = False

    def __init__(self, api_key: str, default_model: str = "gemini-2.0-flash"):
        self.api_key = api_key
        self.default_model = default_model

    async def health_check(self) -> bool:
        return bool(self.api_key)

    async def list_models(self) -> list[ModelCapabilities]:
        return list(GEMINI_MODELS)

    async def generate(self, request: AIRequest) -> AIResponse:
        if not self.api_key:
            raise AIProviderError("Missing Gemini API key.", AIProviderErrorKind.AUTH_FAILED, self.provider_name)

        model = request.model or self.default_model
        user_parts = []
        if request.prior_context.strip():
            user_parts.append(f"Relevant prior context:\n{request.prior_context.strip()}")
        user_parts.append(wrap_untrusted_story_content(request.untrusted_content))

        gen_cfg: dict = {"temperature": request.temperature, "maxOutputTokens": request.max_tokens}
        if request.json_schema is not None:
            gen_cfg["responseMimeType"] = "application/json"

        payload = {
            "systemInstruction": {"parts": [{"text": request.system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": "\n\n".join(user_parts)}]}],
            "generationConfig": gen_cfg,
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=float(request.timeout_seconds)) as client:
                res = await client.post(url, params={"key": self.api_key}, json=payload)
        except httpx.TimeoutException as exc:
            raise AIProviderError("Gemini request timed out.", AIProviderErrorKind.TIMEOUT, self.provider_name) from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Gemini connection failed: {exc}", AIProviderErrorKind.UNAVAILABLE, self.provider_name) from exc

        if res.status_code in (401, 403):
            raise AIProviderError("Gemini auth failed.", AIProviderErrorKind.AUTH_FAILED, self.provider_name)
        if res.status_code == 429:
            raise AIProviderError("Gemini rate limit reached.", AIProviderErrorKind.RATE_LIMITED, self.provider_name, 60.0)
        if res.status_code >= 400:
            raise AIProviderError(f"Gemini HTTP {res.status_code}: {res.text[:220]}", AIProviderErrorKind.UNAVAILABLE, self.provider_name)

        data = res.json()
        raw_text = ""
        try:
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError):
            pass

        parsed = None
        if request.json_schema is not None:
            try:
                parsed = json.loads(raw_text)
            except json.JSONDecodeError as exc:
                raise AIProviderError("Gemini returned invalid JSON.", AIProviderErrorKind.INVALID_SCHEMA, self.provider_name) from exc

        usage = data.get("usageMetadata", {})
        in_tok = usage.get("promptTokenCount")
        out_tok = usage.get("candidatesTokenCount")
        caps = next((m for m in GEMINI_MODELS if m.model_id == model), None)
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
