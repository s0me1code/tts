"""Install / list / uninstall TTS models on this machine."""

from __future__ import annotations

import shutil
from pathlib import Path

from app.local_db import db
from app.paths import model_dir

KOKORO_MODEL_ID = "kokoro-82m"
KOKORO_HF_REPO = "hexgrad/Kokoro-82M"


class ModelNotInstalledError(Exception):
    def __init__(self, model_id: str) -> None:
        self.model_id = model_id
        super().__init__(f"model not installed: {model_id}")


def is_installed(model_id: str) -> bool:
    with db() as conn:
        row = conn.execute(
            "SELECT 1 FROM installed_models WHERE model_id = ?",
            (model_id,),
        ).fetchone()
    if row is None:
        return False
    return model_dir(model_id).is_dir() and any(model_dir(model_id).iterdir())


def list_installed() -> list[dict[str, str]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT model_id, installed_at FROM installed_models ORDER BY model_id"
        ).fetchall()
    out: list[dict[str, str]] = []
    for row in rows:
        mid = str(row["model_id"])
        if model_dir(mid).is_dir():
            out.append({"model_id": mid, "installed_at": str(row["installed_at"])})
    return out


def install_model(model_id: str) -> Path:
    if model_id != KOKORO_MODEL_ID:
        raise ValueError(f"unknown model: {model_id}")

    target = model_dir(model_id)
    if is_installed(model_id):
        return target

    target.mkdir(parents=True, exist_ok=True)
    _download_kokoro(target)

    with db() as conn:
        conn.execute(
            """
            INSERT INTO installed_models (model_id)
            VALUES (?)
            ON CONFLICT(model_id) DO NOTHING
            """,
            (model_id,),
        )
    return target


def uninstall_model(model_id: str) -> None:
    target = model_dir(model_id)
    if target.exists():
        shutil.rmtree(target)
    with db() as conn:
        conn.execute(
            "DELETE FROM installed_models WHERE model_id = ?",
            (model_id,),
        )


def _download_kokoro(target: Path) -> None:
    from huggingface_hub import snapshot_download

    snapshot_download(
        repo_id=KOKORO_HF_REPO,
        local_dir=str(target),
        allow_patterns=[
            "kokoro-v1_0.pth",
            "config.json",
            "voices/*.pt",
        ],
    )
