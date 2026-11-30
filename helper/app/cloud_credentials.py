"""BYO cloud TTS credentials stored in helper SQLite (this machine only)."""

from __future__ import annotations

from typing import Any

from app.local_db import db
from app.models_registry import (
    AZURE_MODEL_ID,
    GOOGLE_MODEL_ID,
    POLLY_MODEL_ID,
)

# provider → model_id that becomes "installed" when keys present
PROVIDER_MODEL: dict[str, str] = {
    "azure": AZURE_MODEL_ID,
    "google": GOOGLE_MODEL_ID,
    "polly": POLLY_MODEL_ID,
}

MODEL_PROVIDER: dict[str, str] = {v: k for k, v in PROVIDER_MODEL.items()}

REQUIRED_FIELDS: dict[str, tuple[str, ...]] = {
    "azure": ("speech_key", "speech_region"),
    "google": ("credentials_json",),
    "polly": ("access_key_id", "secret_access_key", "region"),
}


def ensure_cloud_credentials_table() -> None:
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cloud_credentials (
                provider TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
            """
        )


def set_cloud_credentials(provider: str, fields: dict[str, str]) -> None:
    ensure_cloud_credentials_table()
    if provider not in PROVIDER_MODEL:
        raise ValueError(f"unknown cloud provider: {provider}")
    required = REQUIRED_FIELDS[provider]
    cleaned: dict[str, str] = {}
    for key in required:
        value = (fields.get(key) or "").strip()
        if not value:
            raise ValueError(f"missing credential field: {key}")
        cleaned[key] = value
    import json

    with db() as conn:
        conn.execute(
            """
            INSERT INTO cloud_credentials (provider, payload_json, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(provider) DO UPDATE SET
              payload_json = excluded.payload_json,
              updated_at = excluded.updated_at
            """,
            (provider, json.dumps(cleaned)),
        )


def get_cloud_credentials(provider: str) -> dict[str, str] | None:
    ensure_cloud_credentials_table()
    import json

    with db() as conn:
        row = conn.execute(
            "SELECT payload_json FROM cloud_credentials WHERE provider = ?",
            (provider,),
        ).fetchone()
    if row is None:
        return None
    data = json.loads(str(row["payload_json"]))
    return {str(k): str(v) for k, v in data.items()}


def list_cloud_credential_status() -> list[dict[str, Any]]:
    ensure_cloud_credentials_table()
    out: list[dict[str, Any]] = []
    for provider, model_id in PROVIDER_MODEL.items():
        creds = get_cloud_credentials(provider)
        out.append(
            {
                "provider": provider,
                "model_id": model_id,
                "configured": creds is not None,
                "fields": list(REQUIRED_FIELDS[provider]),
            }
        )
    return out


def clear_cloud_credentials(provider: str) -> None:
    ensure_cloud_credentials_table()
    with db() as conn:
        conn.execute(
            "DELETE FROM cloud_credentials WHERE provider = ?",
            (provider,),
        )


def clear_cloud_credentials_for_model(model_id: str) -> None:
    provider = MODEL_PROVIDER.get(model_id)
    if provider:
        clear_cloud_credentials(provider)


def cloud_model_ready(model_id: str) -> bool:
    provider = MODEL_PROVIDER.get(model_id)
    if not provider:
        return False
    return get_cloud_credentials(provider) is not None
