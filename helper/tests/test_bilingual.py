"""Unit tests for interleaved bilingual synthesis (mocked engines)."""

from __future__ import annotations

import io

import numpy as np
import pytest
import soundfile as sf

from app.bilingual import (
    align_secondary_parts,
    estimate_words,
    peak_normalize,
    synthesize_bilingual,
)
from app.jobs import JobValidationError, enqueue_job, reset_jobs_for_tests
from app.models_registry import KOKORO_MODEL_ID


def _tone(seconds: float, rate: int, freq: float = 220.0) -> np.ndarray:
    t = np.linspace(0, seconds, int(rate * seconds), endpoint=False)
    return (0.2 * np.sin(2 * np.pi * freq * t)).astype(np.float32)


def _synth_factory(rate: int = 24_000, estimated: bool = True):
    def synthesize(text: str):
        audio = _tone(0.2 + 0.02 * len(text), rate)
        timeline = {
            "granularity": "sentence" if estimated else "word",
            "parts": [{"start": 0.0, "end": len(audio) / rate}],
            "marks": [
                {
                    "part": 0,
                    "start": 0.0,
                    "end": len(audio) / rate,
                    "charStart": 0,
                    "charEnd": len(text),
                }
            ],
        }
        return audio, rate, timeline, estimated

    return synthesize


def test_estimate_words_share_time_by_length() -> None:
    marks = estimate_words("uno dos - tres", 1.0, 2.0)
    assert [mark[2:] for mark in marks] == [(0, 3), (4, 7), (10, 14)]


def test_peak_normalize_raises_quiet_audio() -> None:
    quiet = np.array([0.01, -0.01], dtype=np.float32)
    out = peak_normalize(quiet, peak=0.9)
    assert float(np.max(np.abs(out))) == pytest.approx(0.9)


def test_align_secondary_parts_matches_spoken() -> None:
    primary = ["Hello", "", "World"]
    secondary = align_secondary_parts(primary, "Hallo\n\nWelt")
    assert secondary == ["Hallo", "", "Welt"]


def test_align_secondary_rejects_mismatch() -> None:
    with pytest.raises(RuntimeError, match="same number of paragraphs"):
        align_secondary_parts(["A", "B"], "Only one")


def test_interleave_alternates_sides_and_paragraphs() -> None:
    primary = ["Hello there", "Fine"]
    secondary = ["Hallo dort", "Gut"]
    result = synthesize_bilingual(
        primary,
        secondary,
        _synth_factory(24_000),
        _synth_factory(16_000),  # cross-rate
    )
    assert result.translation == secondary
    assert result.primary_text == "Hello there\n\nFine"
    timeline = result.timeline
    assert timeline["granularity"] == "word"
    assert [s["part"] for s in timeline["sentences"]] == [0, 1]
    sides = [(m["sentence"], m["side"]) for m in timeline["marks"]]
    assert sides == sorted(sides, key=lambda item: (item[0], item[1] == "secondary"))
    for mark in timeline["marks"]:
        assert mark["side"] in {"primary", "secondary"}
    audio, rate = sf.read(io.BytesIO(result.wav), dtype="float32")
    assert rate == 24_000
    assert len(audio) > 0
    assert result.duration_sec == pytest.approx(len(audio) / rate, rel=0.05)


def test_enqueue_bilingual_requires_secondary_xor_translate() -> None:
    reset_jobs_for_tests()
    with pytest.raises(JobValidationError, match="exactly one"):
        enqueue_job(
            text="Hello",
            voice_id="v1",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
            bilingual=True,
            secondary_voice_id="v2",
            secondary_engine_voice_id="af_bella",
            secondary_model_id=KOKORO_MODEL_ID,
        )
