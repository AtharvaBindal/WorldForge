"""Server-side encryption helpers for AI provider API keys.

Keys are encrypted at rest with Fernet (AES-128-CBC + HMAC-SHA256).
Plaintext secrets must NEVER be returned to clients or written to logs.
"""

from __future__ import annotations

import os
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken


class SecretConfigError(RuntimeError):
    """Raised when encryption is requested without a valid master key."""


def generate_encryption_key() -> str:
    """Generate a new URL-safe base64 Fernet master key."""
    return Fernet.generate_key().decode("utf-8")


@lru_cache(maxsize=1)
def _get_fernet(raw_key: str) -> Fernet:
    try:
        return Fernet(raw_key.encode("utf-8"))
    except Exception as exc:
        raise SecretConfigError(
            "Invalid WORLDFORGE_ENCRYPTION_KEY format. Expected a 32-byte URL-safe base64 Fernet key."
        ) from exc


def resolve_fernet(explicit_key: str | None = None) -> Fernet:
    key = (explicit_key if explicit_key is not None else os.getenv("WORLDFORGE_ENCRYPTION_KEY", "")).strip()
    if not key:
        raise SecretConfigError(
            "WORLDFORGE_ENCRYPTION_KEY is not configured. Refusing to store or decrypt secrets in plaintext."
        )
    return _get_fernet(key)


def encrypt_secret(plaintext: str, explicit_key: str | None = None) -> str:
    """Encrypt a non-empty secret string and return UTF-8 ciphertext."""
    cleaned = plaintext.strip()
    if not cleaned:
        raise ValueError("Secret value cannot be empty.")
    return resolve_fernet(explicit_key).encrypt(cleaned.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str, explicit_key: str | None = None) -> str:
    """Decrypt Fernet ciphertext; raises SecretConfigError on bad key or tampered data."""
    if not ciphertext:
        raise ValueError("Ciphertext cannot be empty.")
    try:
        return resolve_fernet(explicit_key).decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise SecretConfigError("Failed to decrypt secret: invalid key or corrupted ciphertext.") from exc


def mask_secret(plaintext: str) -> str:
    """Return a safe display mask exposing at most the last 4 characters."""
    cleaned = plaintext.strip()
    if len(cleaned) <= 4:
        return "••••"
    return f"••••{cleaned[-4:]}"
