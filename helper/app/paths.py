"""Where the helper saves this computer's data.

Hosted Postgres holds account and catalog records. This directory holds
the bytes (chapter text, audio, models, voice-samples) and local.db, the
SQLite file for the queue, installed models, the speed benchmark, and
local chapter paths. The website does not write here.
"""

from __future__ import annotations

import os
from pathlib import Path

KINDS = ("text", "audio", "models", "voice-samples", "exports")


def data_dir() -> Path:
    override = os.environ.get("TTS_HELPER_DATA_DIR")
    if override:
        return Path(override).expanduser()
    xdg = os.environ.get("XDG_DATA_HOME")
    root = Path(xdg).expanduser() if xdg else Path.home() / ".local" / "share"
    return root / "tts-helper"


def local_db_path() -> Path:
    return data_dir() / "local.db"


def kind_dir(kind: str) -> Path:
    if kind not in KINDS:
        raise ValueError(f"unknown data kind: {kind}")
    return data_dir() / kind


def model_dir(model_id: str) -> Path:
    _check_name(model_id)
    return kind_dir("models") / model_id


def write_file(kind: str, name: str, data: bytes) -> Path:
    _check_name(name)
    folder = kind_dir(kind)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    path.write_bytes(data)
    return path


def read_file(kind: str, name: str) -> bytes:
    _check_name(name)
    return (kind_dir(kind) / name).read_bytes()


def _check_name(name: str) -> None:
    if not name or name in {".", ".."} or "/" in name or "\\" in name:
        raise ValueError(f"invalid file name: {name}")
