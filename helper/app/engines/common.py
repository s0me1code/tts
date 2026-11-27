"""Shared synthesis types for TTS engines."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any


class UnknownVoiceError(Exception):
    def __init__(self, engine_voice_id: str) -> None:
        self.engine_voice_id = engine_voice_id
        super().__init__(f"unknown voice: {engine_voice_id}")


class SynthesisCancelled(Exception):
    """Raised when a cooperative cancel is requested mid-run."""


class AlignerNotInstalledError(Exception):
    def __init__(self, model_id: str) -> None:
        self.model_id = model_id
        super().__init__(f"aligner not installed: {model_id}")


@dataclass
class SynthesisResult:
    path: Path
    timeline: dict[str, Any]
    timeline_path: Path | None
