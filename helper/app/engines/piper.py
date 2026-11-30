"""Piper ONNX synthesis against a locally installed voice pack."""

from __future__ import annotations

import json
import wave
from collections.abc import Callable
from pathlib import Path

from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import PIPER_MODEL_ID, ModelNotInstalledError, is_installed
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

__all__ = [
    "UnknownVoiceError",
    "SynthesisCancelled",
    "SynthesisResult",
    "synthesize",
]


def _voice_paths(root: Path, engine_voice_id: str) -> tuple[Path, Path]:
    onnx = root / "voices" / f"{engine_voice_id}.onnx"
    cfg = root / "voices" / f"{engine_voice_id}.onnx.json"
    return onnx, cfg


def _report_progress(
    on_progress: Callable[[float], None] | None,
    progress: float,
) -> None:
    if on_progress is None:
        return
    on_progress(max(0.0, min(1.0, float(progress))))


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    device: str = "cpu",
    outfile_name: str | None = None,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> SynthesisResult:
    del device  # Piper is CPU ONNX
    if not is_installed(PIPER_MODEL_ID):
        raise ModelNotInstalledError(PIPER_MODEL_ID)

    root = model_dir(PIPER_MODEL_ID)
    onnx_path, cfg_path = _voice_paths(root, engine_voice_id)
    if not onnx_path.is_file() or not cfg_path.is_file():
        raise UnknownVoiceError(engine_voice_id)

    if should_cancel and should_cancel():
        raise SynthesisCancelled()

    try:
        from piper import PiperVoice
    except ImportError as exc:
        raise RuntimeError(
            "piper-tts is not installed. Add piper-tts to the helper venv."
        ) from exc

    _report_progress(on_progress, 0.05)
    voice = PiperVoice.load(str(onnx_path), config_path=str(cfg_path), use_cuda=False)

    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    stem = outfile_name or f"piper-{engine_voice_id}"
    wav_path = audio_dir / f"{stem}.wav"

    if should_cancel and should_cancel():
        raise SynthesisCancelled()

    with wave.open(str(wav_path), "wb") as wav_file:
        voice.synthesize_wav(text, wav_file)

    _report_progress(on_progress, 0.9)

    duration = _wav_duration_sec(wav_path)
    spans = split_sentences(text)
    timeline = Timeline(granularity="sentence")
    timeline.parts.append(PartSpan(start=0.0, end=duration))
    if spans and duration > 0:
        step = duration / len(spans)
        for i, (cs, ce) in enumerate(spans):
            start = i * step
            end = duration if i == len(spans) - 1 else (i + 1) * step
            timeline.marks.append(Mark(0, start, end, cs, ce, sentence=i))
    timeline_payload = timeline.to_json()

    timeline_path = audio_dir / f"{stem}.timeline.json"
    timeline_path.write_text(json.dumps(timeline_payload), encoding="utf-8")
    _report_progress(on_progress, 1.0)

    return SynthesisResult(
        path=wav_path, timeline=timeline_payload, timeline_path=timeline_path
    )


def _wav_duration_sec(path: Path) -> float:
    with wave.open(str(path), "rb") as wav_file:
        frames = wav_file.getnframes()
        rate = wav_file.getframerate()
        if rate <= 0:
            return 0.0
        return frames / float(rate)
