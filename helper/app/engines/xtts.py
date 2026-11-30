"""Coqui XTTS-v2 — curated reference speakers only (non-commercial CPML)."""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

import numpy as np
import soundfile as sf

from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import XTTS_MODEL_ID, ModelNotInstalledError, is_installed
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# Curated speakers: engine_voice_id → (language, relative ref wav under model dir)
XTTS_VOICES: dict[str, tuple[str, str]] = {
    "xtts_de_female": ("de", "samples/de_female.wav"),
    "xtts_de_male": ("de", "samples/de_male.wav"),
    "xtts_en_female": ("en", "samples/en_female.wav"),
    "xtts_en_male": ("en", "samples/en_male.wav"),
}

SAMPLE_RATE = 24_000


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    device: str = "cpu",
    outfile_name: str | None = None,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> SynthesisResult:
    if engine_voice_id not in XTTS_VOICES:
        raise UnknownVoiceError(engine_voice_id)
    if not is_installed(XTTS_MODEL_ID):
        raise ModelNotInstalledError(XTTS_MODEL_ID)

    language, ref_rel = XTTS_VOICES[engine_voice_id]
    root = model_dir(XTTS_MODEL_ID)
    speaker_wav = root / ref_rel
    if not speaker_wav.is_file():
        # Fall back to any short wav shipped with the model for seed refs.
        candidates = list((root / "samples").glob("*.wav")) if (root / "samples").is_dir() else []
        if not candidates:
            candidates = list(root.rglob("*.wav"))[:1]
        if not candidates:
            raise RuntimeError(
                f"XTTS reference wav missing for {engine_voice_id}; "
                f"place a short clip at {speaker_wav}"
            )
        speaker_wav = candidates[0]

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.05)

    try:
        from TTS.api import TTS
    except ImportError as exc:
        raise RuntimeError(
            "Coqui TTS is not installed. pip install TTS in the helper venv "
            "(non-commercial CPML license)."
        ) from exc

    tts = TTS(model_path=str(root), config_path=str(root / "config.json"), gpu=device != "cpu")
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"xtts-{engine_voice_id}.wav"
    out_path = audio_dir / name

    tts.tts_to_file(
        text=text,
        file_path=str(out_path),
        speaker_wav=str(speaker_wav),
        language=language,
    )

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.9)

    data, sr = sf.read(str(out_path), dtype="float32")
    if getattr(data, "ndim", 1) > 1:
        data = np.asarray(data).mean(axis=1)
    duration = len(data) / float(sr)
    timeline = _sentence_timeline(text, duration)
    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline), encoding="utf-8")
    if on_progress:
        on_progress(1.0)
    return SynthesisResult(path=out_path, timeline=timeline, timeline_path=timeline_path)


def _sentence_timeline(text: str, duration: float) -> dict:
    spans = split_sentences(text)
    timeline = Timeline(granularity="sentence")
    timeline.parts.append(PartSpan(start=0.0, end=duration))
    if spans and duration > 0:
        step = duration / len(spans)
        for i, (cs, ce) in enumerate(spans):
            start = i * step
            end = duration if i == len(spans) - 1 else (i + 1) * step
            timeline.marks.append(Mark(0, start, end, cs, ce, sentence=i))
    return timeline.to_json()
