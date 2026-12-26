"""Local Ollama provider adapter (optional — graceful offline handling)."""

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


class OllamaAdapter(AIProviderAdapter):
    provider_name = "ollama"
    is_local = True

    def __init__(self, base_url: str = "http://127.0.0.1:11434", default_model: str = ""):
        self.base_url = base_url.rstrip("/")
        self.default_model = default_model

    async def health_check(self) -> bool:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                res = await client.get(f"{self.base_url}/api/tags")
                return res.status_code == 200
        except Exception:
            return False

    async def list_models(self) -> list[ModelCapabilities]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.get(f"{self.base_url}/api/tags")
                if res.status_code != 200:
                    return []
                data = res.json()
                models: list[ModelCapabilities] = []
                for item in data.get("models", []):
                    name = str(item.get("name", "")).strip()
                    if not name:
                        continue
                    tier = 2
                    low = name.lower()
                    if any(k in low for k in ("1b", "3b", "4b", "mini", "lite")):
                        tier = 1
                    elif any(k in low for k in ("14b", "27b", "32b", "70b", "r1", "think")):
                        tier = 3
                    models.append(
                        ModelCapabilities(
                            model_id=name,
                            context_window=8192,
                            supports_json_schema=True,
                            supports_tool_calling=False,
                            input_cost_per_1m_usd=None,  # Local hardware/electricity, not billed per token
                            output_cost_per_1m_usd=None,
                            is_local=True,
                            reasoning_tier=tier,
                        )
                    )
                return models
        except Exception:
            return []

    async def generate(self, request: AIRequest) -> AIResponse:
        model = request.model or self.default_model
        if not model:
            discovered = await self.list_models()
            if not discovered:
                raise AIProviderError(
                    "Ollama is unreachable or has no models installed.",
                    kind=AIProviderErrorKind.UNAVAILABLE,
                    provider=self.provider_name,
                )
            model = discovered[0].model_id

        user_parts: list[str] = []
        if request.prior_context.strip():
            user_parts.append(f"Relevant prior context:\n{request.prior_context.strip()}")
        user_parts.append(wrap_untrusted_story_content(request.untrusted_content))

        payload: dict = {
            "model": model,
            "stream": False,
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": "\n\n".join(user_parts)},
            ],
            "options": {"temperature": request.temperature},
        }
        if request.json_schema is not None:
            payload["format"] = request.json_schema

        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=float(request.timeout_seconds)) as client:
                res = await client.post(f"{self.base_url}/api/chat", json=payload)
        except httpx.TimeoutException as exc:
            raise AIProviderError(
                f"Ollama request timed out after {request.timeout_seconds}s.",
                kind=AIProviderErrorKind.TIMEOUT,
                provider=self.provider_name,
            ) from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(
                f"Could not connect to Ollama at {self.base_url}: {exc}",
                kind=AIProviderErrorKind.UNAVAILABLE,
                provider=self.provider_name,
            ) from exc

        if res.status_code == 404:
            raise AIProviderError(
                f"Ollama model '{model}' is not installed.",
                kind=AIProviderErrorKind.MODEL_NOT_FOUND,
                provider=self.provider_name,
            )
        if res.status_code >= 400:
            raise AIProviderError(
                f"Ollama returned HTTP {res.status_code}: {res.text[:200]}",
                kind=AIProviderErrorKind.UNAVAILABLE,
                provider=self.provider_name,
            )

        data = res.json()
        raw_text = str(data.get("message", {}).get("content", ""))
        parsed = None
        if request.json_schema is not None:
            try:
                parsed = json.loads(raw_text)
            except json.JSONDecodeError as exc:
                raise AIProviderError(
                    f"Ollama model '{model}' returned invalid JSON.",
                    kind=AIProviderErrorKind.INVALID_SCHEMA,
                    provider=self.provider_name,
                ) from exc

        return AIResponse(
            provider=self.provider_name,
            model=model,
            execution_location="local",
            raw_text=raw_text,
            parsed_json=parsed,
            input_tokens=data.get("prompt_eval_count"),
            output_tokens=data.get("eval_count"),
            estimated_cost_usd=None,
            cost_is_reported=False,
            latency_ms=int((time.perf_counter() - t0) * 1000),
        )
