"""Central Multi-Provider AI Router with fallback, rate-limit cooldown, and usage logging."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import OLLAMA_BASE_URL
from app.intelligence.crypto import SecretConfigError, decrypt_secret
from app.intelligence.providers.anthropic import AnthropicAdapter
from app.intelligence.providers.base import (
    AIProviderAdapter,
    AIProviderError,
    AIProviderErrorKind,
    AIRequest,
    AIResponse,
    RoutingMode,
)
from app.intelligence.providers.gemini import GeminiAdapter
from app.intelligence.providers.ollama import OllamaAdapter
from app.intelligence.providers.openai_compat import OpenAICompatAdapter
from app.models_intelligence import AIApiKey, AIProviderConfig, AIUsageLog


class NoAvailableProviderError(RuntimeError):
    """Raised when no eligible local or cloud AI provider could fulfill the request."""


def _build_adapter(provider_name: str, endpoint_url: str, api_key: str, default_model: str) -> AIProviderAdapter | None:
    name = provider_name.lower()
    if name == "ollama":
        return OllamaAdapter(base_url=endpoint_url or OLLAMA_BASE_URL, default_model=default_model)
    if name in ("openai", "openrouter", "openai_compat"):
        return OpenAICompatAdapter(name, api_key=api_key, base_url=endpoint_url or None, default_model=default_model)
    if name == "gemini":
        return GeminiAdapter(api_key=api_key, default_model=default_model or "gemini-2.0-flash")
    if name == "anthropic":
        return AnthropicAdapter(api_key=api_key, default_model=default_model or "claude-3-5-haiku-latest")
    return None


def _log_usage(
    db: Session,
    job_id: str | None,
    provider: str,
    model: str,
    task_type: str,
    location: str,
    success: bool,
    response: AIResponse | None = None,
    error_kind: str = "",
):
    db.add(
        AIUsageLog(
            job_id=job_id,
            provider=provider,
            model=model or "unknown",
            task_type=task_type,
            execution_location=location,
            input_tokens=response.input_tokens if response else None,
            output_tokens=response.output_tokens if response else None,
            estimated_cost_usd=response.estimated_cost_usd if response else None,
            cost_is_reported=response.cost_is_reported if response else False,
            success=success,
            error_kind=error_kind,
        )
    )
    db.commit()


class AIRouter:
    """Routes tasks across enabled local & cloud providers with safe fallback."""

    def __init__(self, db: Session, override_adapters: list[AIProviderAdapter] | None = None):
        self.db = db
        self._override_adapters = override_adapters

    def _collect_candidates(self, routing_mode: RoutingMode) -> list[tuple[AIProviderAdapter, AIApiKey | None]]:
        if self._override_adapters is not None:
            return [(a, None) for a in self._override_adapters]

        now = datetime.now(timezone.utc)
        configs = (
            self.db.query(AIProviderConfig)
            .filter(AIProviderConfig.enabled.is_(True))
            .order_by(AIProviderConfig.priority.asc())
            .all()
        )
        candidates: list[tuple[AIProviderAdapter, AIApiKey | None]] = []

        # Ensure default Ollama candidate exists even before manual DB config
        has_ollama_cfg = any(c.provider_name == "ollama" for c in configs)
        if not has_ollama_cfg:
            candidates.append((OllamaAdapter(base_url=OLLAMA_BASE_URL), None))

        for cfg in configs:
            if cfg.is_local or cfg.provider_name == "ollama":
                ad = _build_adapter(cfg.provider_name, cfg.endpoint_url, "", cfg.preferred_model)
                if ad:
                    candidates.append((ad, None))
                continue

            keys = (
                self.db.query(AIApiKey)
                .filter(AIApiKey.provider_id == cfg.id, AIApiKey.enabled.is_(True))
                .order_by(AIApiKey.priority.asc())
                .all()
            )
            for k in keys:
                if k.cooldown_until:
                    cd = k.cooldown_until if k.cooldown_until.tzinfo else k.cooldown_until.replace(tzinfo=timezone.utc)
                    if cd > now:
                        continue
                try:
                    plain = decrypt_secret(k.encrypted_key)
                except SecretConfigError:
                    continue
                ad = _build_adapter(cfg.provider_name, cfg.endpoint_url, plain, cfg.preferred_model)
                if ad:
                    candidates.append((ad, k))

        if routing_mode == RoutingMode.LOCAL_FIRST:
            candidates.sort(key=lambda pair: 0 if pair[0].is_local else 1)
        elif routing_mode == RoutingMode.CLOUD_FIRST:
            candidates.sort(key=lambda pair: 0 if not pair[0].is_local else 1)
        elif routing_mode == RoutingMode.CHEAPEST:
            candidates.sort(key=lambda pair: (0 if pair[0].is_local else 1, pair[0].provider_name))
        return candidates

    async def route(
        self,
        request: AIRequest,
        routing_mode: RoutingMode = RoutingMode.LOCAL_FIRST,
        job_id: str | None = None,
    ) -> AIResponse:
        candidates = self._collect_candidates(routing_mode)
        if not candidates:
            raise NoAvailableProviderError(
                "No AI providers are available. Start local Ollama or configure a cloud API key in Settings -> AI & Ollama."
            )

        errors: list[str] = []
        for adapter, key_row in candidates:
            try:
                res = await adapter.generate(request)
                _log_usage(
                    self.db,
                    job_id=job_id,
                    provider=res.provider,
                    model=res.model,
                    task_type=request.task.value,
                    location=res.execution_location,
                    success=True,
                    response=res,
                )
                return res
            except AIProviderError as exc:
                errors.append(f"{adapter.provider_name}: {exc}")
                _log_usage(
                    self.db,
                    job_id=job_id,
                    provider=adapter.provider_name,
                    model=request.model or "",
                    task_type=request.task.value,
                    location="local" if adapter.is_local else "cloud",
                    success=False,
                    error_kind=exc.kind.value,
                )
                if key_row is not None:
                    key_row.last_error = str(exc)[:400]
                    if exc.kind == AIProviderErrorKind.RATE_LIMITED:
                        delay = exc.retry_after_seconds or 60.0
                        key_row.cooldown_until = datetime.now(timezone.utc) + timedelta(seconds=delay)
                    self.db.commit()
                # Try next eligible provider/key (bounded — never loops infinitely)
                continue

        raise NoAvailableProviderError(
            "All eligible AI providers failed: " + " | ".join(errors[:4])
        )
