"""Qwen3-TTS CustomVoice synthesis with optional ForcedAligner word timelines."""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf

from app.engines.common import (
    AlignerNotInstalledError,
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import (
    QWEN_ALIGNER_MODEL_ID,
    QWEN_TTS_MODEL_ID,
    ModelNotInstalledError,
    is_installed,
)
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# Default CustomVoice sample rate (Qwen3-TTS-12Hz family).
SAMPLE_RATE = 24_000

_LANG_BY_CODE: dict[str, str] = {
    "zh": "Chinese",
    "en": "English",
    "ja": "Japanese",
    "ko": "Korean",
    "de": "German",
    "fr": "French",
    "ru": "Russian",
    "pt": "Portuguese",
    "es": "Spanish",
    "it": "Italian",
}

_SPEAKERS = frozenset(
    {
        "Vivian",
        "Serena",
        "Uncle_Fu",
        "Dylan",
        "Eric",
        "Ryan",
        "Aiden",
        "Ono_Anna",
        "Sohee",
    }
)

_ENGINE_VOICE_RE = re.compile(
    r"^(?P<lang>zh|en|ja|ko|de|fr|ru|pt|es|it)_(?P<speaker>[A-Za-z_]+)$"
)

# (start_sec, end_sec, char_start, char_end)
RawMark = tuple[float, float, int | None, int | None]


def parse_engine_voice_id(engine_voice_id: str) -> tuple[str, str]:
    """Return (speaker, Qwen language name) from `{lang}_{Speaker}`."""
    match = _ENGINE_VOICE_RE.match(engine_voice_id)
    if match is None:
        raise UnknownVoiceError(engine_voice_id)
    lang_code = match.group("lang")
    speaker = match.group("speaker")
    language = _LANG_BY_CODE.get(lang_code)
    if language is None or speaker not in _SPEAKERS:
        raise UnknownVoiceError(engine_voice_id)
    return speaker, language


def _report_progress(
    on_progress: Callable[[float], None] | None,
    progress: float,
) -> None:
    if on_progress is None:
        return
    on_progress(max(0.0, min(1.0, float(progress))))


def _as_float32(audio: Any) -> np.ndarray:
    arr = np.asarray(audio, dtype=np.float32)
    if arr.ndim > 1:
        arr = arr.reshape(-1)
    return arr


def _load_tts(device: str) -> Any:
    import torch
    from qwen_tts import Qwen3TTSModel

    root = model_dir(QWEN_TTS_MODEL_ID)
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    device_map = "cpu" if device == "cpu" else device
    return Qwen3TTSModel.from_pretrained(
        str(root),
        device_map=device_map,
        dtype=dtype,
    )


def _load_aligner(device: str) -> Any:
    import torch
    from qwen_asr import Qwen3ForcedAligner

    root = model_dir(QWEN_ALIGNER_MODEL_ID)
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    device_map = "cpu" if device == "cpu" else device
    return Qwen3ForcedAligner.from_pretrained(
        str(root),
        dtype=dtype,
        device_map=device_map,
    )


def _generate_one(
    model: Any,
    text: str,
    *,
    speaker: str,
    language: str,
) -> tuple[np.ndarray, int]:
    wavs, sr = model.generate_custom_voice(
        text=text,
        language=language,
        speaker=speaker,
    )
    audio = wavs[0] if isinstance(wavs, (list, tuple)) else wavs
    return _as_float32(audio), int(sr)


def _word_marks_from_aligner(
    text: str,
    audio: np.ndarray,
    sample_rate: int,
    language: str,
    aligner: Any,
    *,
    offset_sec: float = 0.0,
    char_base: int = 0,
) -> list[RawMark]:
    results = aligner.align(
        audio=(audio, sample_rate),
        text=text,
        language=language,
    )
    items = results[0] if results else []
    marks: list[RawMark] = []
    cursor = 0
    for item in items:
        word = str(getattr(item, "text", "") or "").strip()
        if not word:
            continue
        start_ts = getattr(item, "start_time", None)
        end_ts = getattr(item, "end_time", None)
        if start_ts is None or end_ts is None:
            continue
        local_start = text.find(word, cursor)
        if local_start < 0:
            local_start = text.lower().find(word.lower(), cursor)
        if local_start >= 0:
            cursor = local_start + len(word)
            char_start = char_base + local_start
            char_end = char_base + cursor
        else:
            char_start = None
            char_end = None
        marks.append(
            (
                offset_sec + float(start_ts),
                offset_sec + float(end_ts),
                char_start,
                char_end,
            )
        )
    return marks


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    outfile_name: str | None = None,
    device: str = "cpu",
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
    word_timestamps: bool = False,
) -> SynthesisResult:
    if not is_installed(QWEN_TTS_MODEL_ID):
        raise ModelNotInstalledError(QWEN_TTS_MODEL_ID)
    if word_timestamps and not is_installed(QWEN_ALIGNER_MODEL_ID):
        raise AlignerNotInstalledError(QWEN_ALIGNER_MODEL_ID)

    speaker, language = parse_engine_voice_id(engine_voice_id)
    model = _load_tts(device)
    aligner = _load_aligner(device) if word_timestamps else None

    spans = split_sentences(text)
    if not spans:
        raise RuntimeError("Qwen3 produced no audio (empty text)")

    chunks: list[np.ndarray] = []
    marks: list[RawMark] = []
    sample_rate = SAMPLE_RATE
    offset = 0
    total = len(spans)
    _report_progress(on_progress, 0.0)

    for index, (char_start, char_end) in enumerate(spans):
        if should_cancel and should_cancel():
            raise SynthesisCancelled()
        sentence = text[char_start:char_end]
        audio, sample_rate = _generate_one(
            model, sentence, speaker=speaker, language=language
        )
        start_sec = offset / sample_rate
        end_sec = (offset + len(audio)) / sample_rate
        if word_timestamps and aligner is not None:
            marks.extend(
                _word_marks_from_aligner(
                    sentence,
                    audio,
                    sample_rate,
                    language,
                    aligner,
                    offset_sec=start_sec,
                    char_base=char_start,
                )
            )
        else:
            marks.append((start_sec, end_sec, char_start, char_end))
        chunks.append(audio)
        offset += len(audio)
        _report_progress(on_progress, (index + 1) / total)

    if not chunks:
        raise RuntimeError("Qwen3 produced no audio")
    _report_progress(on_progress, 1.0)

    audio_out = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
    duration = len(audio_out) / sample_rate
    granularity = "word" if word_timestamps else "sentence"
    timeline = Timeline(granularity=granularity)  # type: ignore[arg-type]
    timeline.parts.append(PartSpan(start=0.0, end=duration))
    timeline.marks.extend(
        Mark(0, start, end, cs, ce) for start, end, cs, ce in marks
    )
    timeline_json = timeline.to_json()

    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"qwen3-{engine_voice_id}.wav"
    out_path = audio_dir / name
    sf.write(str(out_path), audio_out, sample_rate)

    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline_json), encoding="utf-8")

    return SynthesisResult(
        path=out_path,
        timeline=timeline_json,
        timeline_path=timeline_path,
    )
