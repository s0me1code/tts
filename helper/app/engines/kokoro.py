"""Kokoro-82M synthesis against a locally installed model tree."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

import numpy as np
import soundfile as sf

from app.models_registry import (
    KOKORO_HF_REPO,
    KOKORO_MODEL_ID,
    ModelNotInstalledError,
    is_installed,
)
from app.paths import kind_dir, model_dir

SAMPLE_RATE = 24_000

_LANG_BY_PREFIX = {
    "a": "a",
    "b": "b",
    "j": "j",
    "z": "z",
    "e": "e",
    "f": "f",
    "h": "h",
    "i": "i",
    "p": "p",
}


class UnknownVoiceError(Exception):
    def __init__(self, engine_voice_id: str) -> None:
        self.engine_voice_id = engine_voice_id
        super().__init__(f"unknown Kokoro voice: {engine_voice_id}")


class SynthesisCancelled(Exception):
    """Raised when a cooperative cancel is requested mid-run."""


def _voice_pack_path(root: Path, engine_voice_id: str) -> Path:
    return root / "voices" / f"{engine_voice_id}.pt"


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    outfile_name: str | None = None,
    device: str = "cpu",
    should_cancel: Callable[[], bool] | None = None,
) -> Path:
    if not is_installed(KOKORO_MODEL_ID):
        raise ModelNotInstalledError(KOKORO_MODEL_ID)

    root = model_dir(KOKORO_MODEL_ID)
    voice_path = _voice_pack_path(root, engine_voice_id)
    if not voice_path.is_file():
        raise UnknownVoiceError(engine_voice_id)

    prefix = engine_voice_id[:1]
    lang_code = _LANG_BY_PREFIX.get(prefix)
    if lang_code is None:
        raise UnknownVoiceError(engine_voice_id)

    model_file = root / "kokoro-v1_0.pth"
    config_file = root / "config.json"
    if not model_file.is_file() or not config_file.is_file():
        raise ModelNotInstalledError(KOKORO_MODEL_ID)

    from kokoro import KModel, KPipeline

    kmodel = KModel(
        repo_id=KOKORO_HF_REPO,
        config=str(config_file),
        model=str(model_file),
    )
    pipeline = KPipeline(
        lang_code=lang_code,
        repo_id=KOKORO_HF_REPO,
        model=kmodel,
        device=device,
    )

    chunks: list[np.ndarray] = []
    for _gs, _ps, audio in pipeline(text, voice=str(voice_path)):
        if should_cancel and should_cancel():
            raise SynthesisCancelled()
        chunks.append(np.asarray(audio, dtype=np.float32))

    if not chunks:
        raise RuntimeError("Kokoro produced no audio")

    audio_out = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"kokoro-{engine_voice_id}.wav"
    out_path = audio_dir / name
    sf.write(str(out_path), audio_out, SAMPLE_RATE)
    return out_path
