"""Chatterbox multilingual TTS (Resemble AI) — curated speakers only."""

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
from app.models_registry import (
    CHATTERBOX_MODEL_ID,
    ModelNotInstalledError,
    is_installed,
)
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# Curated built-in / demo speaker ids (no user cloning).
CHATTERBOX_VOICES = frozenset(
    {
        "de_default",
        "en_default",
    }
)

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
    if engine_voice_id not in CHATTERBOX_VOICES:
        raise UnknownVoiceError(engine_voice_id)
    if not is_installed(CHATTERBOX_MODEL_ID):
        raise ModelNotInstalledError(CHATTERBOX_MODEL_ID)

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.05)

    root = model_dir(CHATTERBOX_MODEL_ID)
    language = "de" if engine_voice_id.startswith("de") else "en"

    try:
        # Prefer multilingual API when present.
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        model = ChatterboxMultilingualTTS.from_local(str(root), device=device)
        wav = model.generate(text, language_id=language)
    except Exception:
        try:
            from chatterbox.tts import ChatterboxTTS

            model = ChatterboxTTS.from_local(str(root), device=device)
            wav = model.generate(text)
        except ImportError as exc:
            raise RuntimeError(
                "chatterbox-tts is not installed. "
                "pip install chatterbox-tts in the helper venv."
            ) from exc

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.9)

    if hasattr(wav, "detach"):
        audio = np.asarray(wav.detach().cpu().numpy(), dtype=np.float32)
    else:
        audio = np.asarray(wav, dtype=np.float32)
    if audio.ndim > 1:
        audio = audio.squeeze()

    sr = int(getattr(model, "sr", SAMPLE_RATE))
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"chatterbox-{engine_voice_id}.wav"
    out_path = audio_dir / name
    sf.write(str(out_path), audio, sr)

    duration = len(audio) / float(sr)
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
