"""Kokoro-82M synthesis against a locally installed model tree."""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf

from app.models_registry import (
    KOKORO_HF_REPO,
    KOKORO_MODEL_ID,
    ModelNotInstalledError,
    is_installed,
)
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

SAMPLE_RATE = 24_000

# English prefixes get word-level timing; others are sentence-timed.
_WORD_TIMING_PREFIXES = frozenset({"a", "b"})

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

# (start_sec, end_sec, char_start, char_end), relative to the start of one part
RawMark = tuple[float, float, int | None, int | None]


class UnknownVoiceError(Exception):
    def __init__(self, engine_voice_id: str) -> None:
        self.engine_voice_id = engine_voice_id
        super().__init__(f"unknown Kokoro voice: {engine_voice_id}")


class SynthesisCancelled(Exception):
    """Raised when a cooperative cancel is requested mid-run."""


@dataclass
class SynthesisResult:
    path: Path
    timeline: dict[str, Any]
    timeline_path: Path | None


def _voice_pack_path(root: Path, engine_voice_id: str) -> Path:
    return root / "voices" / f"{engine_voice_id}.pt"


def _timing_for_voice(engine_voice_id: str) -> str:
    return "word" if engine_voice_id[:1] in _WORD_TIMING_PREFIXES else "sentence"


def _audio_from_result(result: Any) -> np.ndarray | None:
    """Normalize Kokoro yield items (Result object or legacy 3-tuple)."""
    if isinstance(result, tuple) and len(result) >= 3:
        audio = result[2]
        if audio is None:
            return None
        if hasattr(audio, "detach"):
            return np.asarray(audio.detach().cpu().numpy(), dtype=np.float32)
        return np.asarray(audio, dtype=np.float32)
    audio = getattr(result, "audio", None)
    if audio is None:
        return None
    if hasattr(audio, "detach"):
        return np.asarray(audio.detach().cpu().numpy(), dtype=np.float32)
    return np.asarray(audio, dtype=np.float32)


def _tokens_from_result(result: Any) -> list[Any]:
    if isinstance(result, tuple):
        return []
    tokens = getattr(result, "tokens", None)
    return list(tokens) if tokens else []


def _text_index_from_result(result: Any) -> int | None:
    if isinstance(result, tuple):
        return None
    idx = getattr(result, "text_index", None)
    return int(idx) if idx is not None else None


def _report_progress(
    on_progress: Callable[[float], None] | None,
    progress: float,
) -> None:
    if on_progress is None:
        return
    on_progress(max(0.0, min(1.0, float(progress))))


def _render_words(
    text: str,
    voice_ref: str,
    pipeline: Any,
    should_cancel: Callable[[], bool] | None,
    on_progress: Callable[[float], None] | None = None,
) -> tuple[list[np.ndarray], list[RawMark]]:
    chunks: list[np.ndarray] = []
    marks: list[RawMark] = []
    offset = 0
    cursor = 0
    total = max(len(text), 1)
    for result in pipeline(text, voice=voice_ref, split_pattern=r"\n+"):
        if should_cancel and should_cancel():
            raise SynthesisCancelled()
        audio = _audio_from_result(result)
        if audio is None:
            continue
        for token in _tokens_from_result(result):
            token_text = getattr(token, "text", "") or ""
            char_start = text.find(token_text, cursor) if token_text else -1
            if char_start >= 0:
                cursor = char_start + len(token_text)
            spoken_word = any(char.isalnum() for char in token_text)
            start_ts = getattr(token, "start_ts", None)
            end_ts = getattr(token, "end_ts", None)
            phonemes = getattr(token, "phonemes", None)
            if not spoken_word or not phonemes or start_ts is None or end_ts is None:
                continue
            marks.append(
                (
                    offset / SAMPLE_RATE + float(start_ts),
                    offset / SAMPLE_RATE + float(end_ts),
                    char_start if char_start >= 0 else None,
                    cursor if char_start >= 0 else None,
                )
            )
        chunks.append(audio)
        offset += len(audio)
        _report_progress(on_progress, cursor / total)
    return chunks, marks


def _render_sentences(
    text: str,
    voice_ref: str,
    pipeline: Any,
    should_cancel: Callable[[], bool] | None,
    on_progress: Callable[[float], None] | None = None,
) -> tuple[list[np.ndarray], list[RawMark]]:
    spans = split_sentences(text)
    if not spans:
        return [], []
    chunks: list[np.ndarray] = []
    marks: list[RawMark] = []
    offset = 0
    last_index: int | None = None
    sentences = [text[start:end] for start, end in spans]
    total = len(spans)
    for result in pipeline(sentences, voice=voice_ref, split_pattern=None):
        if should_cancel and should_cancel():
            raise SynthesisCancelled()
        audio = _audio_from_result(result)
        text_index = _text_index_from_result(result)
        if audio is None:
            continue
        # Legacy tuple API has no text_index: fall back to sequential spans.
        if text_index is None:
            text_index = last_index + 1 if last_index is not None else 0
            if text_index >= len(spans):
                continue
        start_sec = offset / SAMPLE_RATE
        end_sec = (offset + len(audio)) / SAMPLE_RATE
        if text_index == last_index and marks:
            marks[-1] = (marks[-1][0], end_sec, marks[-1][2], marks[-1][3])
        else:
            char_start, char_end = spans[text_index]
            marks.append((start_sec, end_sec, char_start, char_end))
        last_index = text_index
        chunks.append(audio)
        offset += len(audio)
        _report_progress(on_progress, (text_index + 1) / total)
    return chunks, marks


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    outfile_name: str | None = None,
    device: str = "cpu",
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> SynthesisResult:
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

    import torch
    from kokoro import KModel, KPipeline

    # MIOpen's LSTM kernel fails on gfx1102 (miopenStatusUnknownError);
    # PyTorch's own GPU kernels work. Same workaround as 2026/tts.
    if device != "cpu":
        torch.backends.cudnn.enabled = False

    # KPipeline only applies `device` when it constructs the model itself;
    # a passed-in KModel stays on CPU unless we move it.
    kmodel = (
        KModel(
            repo_id=KOKORO_HF_REPO,
            config=str(config_file),
            model=str(model_file),
        )
        .to(device)
        .eval()
    )
    pipeline = KPipeline(
        lang_code=lang_code,
        repo_id=KOKORO_HF_REPO,
        model=kmodel,
        device=device,
    )

    voice_ref = str(voice_path)
    granularity = _timing_for_voice(engine_voice_id)
    _report_progress(on_progress, 0.0)
    if granularity == "word":
        chunks, raw_marks = _render_words(
            text, voice_ref, pipeline, should_cancel, on_progress
        )
    else:
        chunks, raw_marks = _render_sentences(
            text, voice_ref, pipeline, should_cancel, on_progress
        )

    if not chunks:
        raise RuntimeError("Kokoro produced no audio")
    _report_progress(on_progress, 1.0)

    audio_out = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
    duration = len(audio_out) / SAMPLE_RATE
    timeline = Timeline(granularity=granularity)  # type: ignore[arg-type]
    timeline.parts.append(PartSpan(start=0.0, end=duration))
    timeline.marks.extend(
        Mark(0, start, end, char_start, char_end)
        for start, end, char_start, char_end in raw_marks
    )
    timeline_json = timeline.to_json()

    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"kokoro-{engine_voice_id}.wav"
    out_path = audio_dir / name
    sf.write(str(out_path), audio_out, SAMPLE_RATE)

    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline_json), encoding="utf-8")

    return SynthesisResult(
        path=out_path,
        timeline=timeline_json,
        timeline_path=timeline_path,
    )
