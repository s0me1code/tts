"""Interleaved dual-language synthesis (ported from 2026/tts, paragraph-aligned)."""

from __future__ import annotations

import io
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np
import soundfile as sf

from app.translate import split_paragraphs

TimelineSide = Literal["primary", "secondary"]

#: Scripts written without spaces; each character is timed as its own word.
_UNSPACED = "\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff"
_WORD = re.compile(rf"[{_UNSPACED}]|[^\s{_UNSPACED}]+")

#: Peak target after per-piece normalize (cross-engine level match).
_PEAK = 0.9


@dataclass(frozen=True)
class BilingualResult:
    wav: bytes
    duration_sec: float
    timeline: dict[str, Any]
    #: L2 paragraph texts aligned with primary parts (empty string where primary was empty).
    translation: list[str]
    #: Primary text joined with blank lines (stored on the processing run).
    primary_text: str


@dataclass(frozen=True)
class _Recording:
    """One language: every spoken paragraph as its own part."""

    audio: np.ndarray
    rate: int
    parts: list[dict[str, float]]
    marks_by_part: list[list[dict[str, Any]]]
    estimated: bool

    def piece(self, index: int) -> np.ndarray:
        start = round(self.parts[index]["start"] * self.rate)
        if index + 1 < len(self.parts):
            end = round(self.parts[index + 1]["start"] * self.rate)
        else:
            end = len(self.audio)
        return self.audio[start:end]


#: Synthesize one paragraph → (audio float32 mono, sample_rate, timeline dict, estimated_words).
ParagraphSynth = Callable[[str], tuple[np.ndarray, int, dict[str, Any], bool]]


def spoken_parts(parts: list[str]) -> list[int]:
    return [index for index, part in enumerate(parts) if part.strip()]


def estimate_words(
    text: str, start: float, end: float
) -> list[tuple[float, float, int, int]]:
    words = [
        (match.start(), match.end())
        for match in _WORD.finditer(text)
        if any(c.isalnum() for c in match.group())
    ]
    if not words:
        return [(start, end, 0, len(text))]
    total = sum(word_end - word_start for word_start, word_end in words)
    marks: list[tuple[float, float, int, int]] = []
    cursor = start
    for word_start, word_end in words:
        duration = (end - start) * (word_end - word_start) / total
        marks.append((cursor, cursor + duration, word_start, word_end))
        cursor += duration
    return marks


def peak_normalize(audio: np.ndarray, peak: float = _PEAK) -> np.ndarray:
    samples = np.asarray(audio, dtype=np.float32)
    if samples.ndim > 1:
        samples = samples.mean(axis=1).astype(np.float32)
    magnitude = float(np.max(np.abs(samples))) if samples.size else 0.0
    if magnitude < 1e-8:
        return samples
    return (samples * (peak / magnitude)).astype(np.float32)


def resample(audio: np.ndarray, source_rate: int, target_rate: int) -> np.ndarray:
    if source_rate == target_rate:
        return np.asarray(audio, dtype=np.float32)
    positions = (
        np.arange(round(len(audio) * target_rate / source_rate)) * source_rate / target_rate
    )
    return np.interp(positions, np.arange(len(audio)), audio).astype(np.float32)


def _decode(
    wav: bytes | np.ndarray, rate: int | None, source_rate: int | None = None
) -> tuple[np.ndarray, int]:
    if isinstance(wav, np.ndarray):
        audio = np.asarray(wav, dtype=np.float32)
        if audio.ndim > 1:
            audio = audio.mean(axis=1).astype(np.float32)
        src = source_rate or rate
        if src is None:
            raise RuntimeError("sample rate required for ndarray audio")
        if rate is None or rate == src:
            return audio, src
        return resample(audio, src, rate), rate
    audio, file_rate = sf.read(io.BytesIO(wav), dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if rate is None or rate == file_rate:
        return np.asarray(audio, dtype=np.float32), int(file_rate)
    return resample(audio, int(file_rate), rate), rate


def recording_from_paragraphs(
    texts: list[str],
    synthesize: ParagraphSynth,
) -> _Recording:
    """Synthesize each non-empty paragraph and build a multi-part recording."""
    chunks: list[np.ndarray] = []
    parts: list[dict[str, float]] = []
    marks_by_part: list[list[dict[str, Any]]] = []
    rate: int | None = None
    estimated = False
    cursor = 0.0

    for text in texts:
        audio, piece_rate, timeline, piece_estimated = synthesize(text)
        audio = peak_normalize(audio)
        if rate is None:
            rate = piece_rate
        elif piece_rate != rate:
            audio = resample(audio, piece_rate, rate)
        estimated = estimated or piece_estimated
        duration = len(audio) / rate
        part_index = len(parts)
        parts.append({"start": cursor, "end": cursor + duration})
        own_marks: list[dict[str, Any]] = []
        for mark in timeline.get("marks") or []:
            own_marks.append(
                {
                    "part": part_index,
                    "start": cursor + float(mark["start"]),
                    "end": cursor + float(mark["end"]),
                    "charStart": mark.get("charStart"),
                    "charEnd": mark.get("charEnd"),
                }
            )
        marks_by_part.append(own_marks)
        chunks.append(audio)
        cursor += duration

    if rate is None:
        raise RuntimeError("No paragraphs to synthesize")
    samples = (
        np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)
    )
    return _Recording(samples, rate, parts, marks_by_part, estimated)


def _piece_words(
    recording: _Recording, index: int, text: str
) -> list[tuple[float, float, int | None, int | None]]:
    span = recording.parts[index]
    own = [
        {
            **mark,
            "start": mark["start"] - span["start"],
            "end": mark["end"] - span["start"],
        }
        for mark in recording.marks_by_part[index]
    ]
    if not own:
        return list(estimate_words(text, 0.0, span["end"] - span["start"]))
    if not recording.estimated:
        return [
            (mark["start"], mark["end"], mark.get("charStart"), mark.get("charEnd"))
            for mark in own
        ]
    if any(
        mark.get("charStart") is None or mark.get("charEnd") is None for mark in own
    ):
        return list(estimate_words(text, own[0]["start"], own[-1]["end"]))
    return [
        (start, end, mark["charStart"] + char_start, mark["charStart"] + char_end)
        for mark in own
        for start, end, char_start, char_end in estimate_words(
            text[mark["charStart"] : mark["charEnd"]], mark["start"], mark["end"]
        )
    ]


def align_secondary_parts(
    primary_parts: list[str], secondary_text: str
) -> list[str]:
    """Split secondary on blank lines; pad/truncate to primary spoken count."""
    secondary = split_paragraphs(secondary_text)
    spoken = spoken_parts(primary_parts)
    if len(secondary) != len(spoken):
        # Soft align: if counts differ, use one secondary blob per spoken part when
        # secondary has a single paragraph; otherwise require equal counts.
        if len(secondary) == 1 and len(spoken) > 1:
            raise RuntimeError(
                "Secondary text must have the same number of paragraphs as primary"
            )
        if len(secondary) != len(spoken):
            raise RuntimeError(
                f"Paragraph mismatch: primary has {len(spoken)} spoken parts, "
                f"secondary has {len(secondary)}"
            )
    texts = [""] * len(primary_parts)
    for part, text in zip(spoken, secondary, strict=True):
        texts[part] = text
    return texts


def synthesize_bilingual(
    primary_parts: list[str],
    secondary_parts: list[str],
    synthesize_primary: ParagraphSynth,
    synthesize_secondary: ParagraphSynth,
    *,
    on_progress: Callable[[float], None] | None = None,
) -> BilingualResult:
    """Speak each paragraph primary then secondary into one WAV with sided marks."""
    spoken = spoken_parts(primary_parts)
    if not spoken:
        raise RuntimeError("No primary text to synthesize")
    if len(secondary_parts) != len(primary_parts):
        raise RuntimeError("secondary_parts must match primary_parts length")

    sources = [primary_parts[part] for part in spoken]
    targets = [secondary_parts[part] for part in spoken]
    total = max(len(sources) * 2, 1)

    def report(done: int) -> None:
        if on_progress:
            on_progress(done / total)

    done = 0

    def wrap(
        synthesize: ParagraphSynth, texts: list[str]
    ) -> _Recording:
        nonlocal done

        def one(text: str) -> tuple[np.ndarray, int, dict[str, Any], bool]:
            nonlocal done
            result = synthesize(text)
            done += 1
            report(done)
            return result

        return recording_from_paragraphs(texts, one)

    primary = wrap(synthesize_primary, sources)
    secondary_rec = wrap(synthesize_secondary, targets)
    # Resample secondary pieces to primary rate via re-decode of whole recording.
    if secondary_rec.rate != primary.rate:
        audio = resample(secondary_rec.audio, secondary_rec.rate, primary.rate)
        scale = primary.rate / secondary_rec.rate
        parts = [
            {"start": span["start"] * scale, "end": span["end"] * scale}
            for span in secondary_rec.parts
        ]
        marks_by_part: list[list[dict[str, Any]]] = []
        for group in secondary_rec.marks_by_part:
            marks_by_part.append(
                [
                    {
                        **mark,
                        "start": mark["start"] * scale,
                        "end": mark["end"] * scale,
                    }
                    for mark in group
                ]
            )
        secondary_rec = _Recording(
            audio, primary.rate, parts, marks_by_part, secondary_rec.estimated
        )

    chunks: list[np.ndarray] = []
    offset = 0
    rate = primary.rate
    part_spans: list[dict[str, float] | None] = [None] * len(primary_parts)
    marks: list[dict[str, Any]] = []
    sentences: list[dict[str, Any]] = []

    for index, part in enumerate(spoken):
        pieces: list[tuple[TimelineSide, _Recording, str]] = [
            ("primary", primary, primary_parts[part]),
            ("secondary", secondary_rec, secondary_parts[part]),
        ]
        sentence_start = offset / rate
        speech_end = sentence_start
        for side, recording, text in pieces:
            piece_start = offset / rate
            span = recording.parts[index]
            speech_end = piece_start + span["end"] - span["start"]
            for word_start, word_end, char_start, char_end in _piece_words(
                recording, index, text
            ):
                marks.append(
                    {
                        "part": part,
                        "start": round(piece_start + word_start, 3),
                        "end": round(piece_start + word_end, 3),
                        "charStart": char_start,
                        "charEnd": char_end,
                        "side": side,
                        "sentence": index,
                    }
                )
            piece = peak_normalize(recording.piece(index))
            chunks.append(piece)
            offset += len(piece)
        sentences.append(
            {
                "part": part,
                "start": round(sentence_start, 3),
                "end": round(speech_end, 3),
                "primary": {"charStart": 0, "charEnd": len(primary_parts[part])},
                "secondary": {
                    "charStart": 0,
                    "charEnd": len(secondary_parts[part]),
                },
            }
        )
        known = part_spans[part]
        part_spans[part] = {
            "start": known["start"] if known else sentence_start,
            "end": speech_end,
        }

    samples = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)
    buffer = io.BytesIO()
    sf.write(buffer, samples, rate, format="WAV", subtype="PCM_16")
    duration = len(samples) / rate if rate else 0.0
    filled: list[dict[str, float]] = []
    for span in part_spans:
        previous_end = filled[-1]["end"] if filled else 0.0
        filled.append(span or {"start": previous_end, "end": previous_end})
    timeline = {
        "granularity": "word",
        "parts": [
            {key: round(value, 3) for key, value in span.items()} for span in filled
        ],
        "marks": marks,
        "sentences": sentences,
    }
    return BilingualResult(
        wav=buffer.getvalue(),
        duration_sec=duration,
        timeline=timeline,
        translation=list(secondary_parts),
        primary_text="\n\n".join(primary_parts),
    )
