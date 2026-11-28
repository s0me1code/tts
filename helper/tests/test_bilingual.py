"""Unit tests for interleaved bilingual synthesis (mocked engines)."""

from __future__ import annotations

import io
import shutil
import tempfile
import threading
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest
import soundfile as sf

from app.bilingual import (
    BilingualResult,
    align_secondary_parts,
    estimate_words,
    peak_normalize,
    synthesize_bilingual,
)
from app.jobs import (
    JobValidationError,
    _run_bilingual_job,
    enqueue_job,
    get_job,
    pause_queue,
    put_job_for_tests,
    reset_jobs_for_tests,
    stop_job,
)
from app.models_registry import KOKORO_MODEL_ID


@pytest.fixture()
def helper_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("TTS_HELPER_DATA_DIR", str(tmp_path))
    reset_jobs_for_tests()
    yield tmp_path
    reset_jobs_for_tests()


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


def test_enqueue_bilingual_requires_secondary_xor_translate(helper_data_dir) -> None:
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


def test_enqueue_bilingual_starts_queued_phase(helper_data_dir) -> None:
    pause_queue()
    job = enqueue_job(
        text="Hello",
        voice_id="v1",
        engine_voice_id="af_heart",
        model_id=KOKORO_MODEL_ID,
        bilingual=True,
        secondary_voice_id="v2",
        secondary_engine_voice_id="af_bella",
        secondary_model_id=KOKORO_MODEL_ID,
        translate_to="es",
    )
    assert job["phase"] == "queued"
    assert job["progress"] == 0.0
    stop_job(job["id"])


def test_bilingual_job_translating_then_synthesizing_progress(helper_data_dir) -> None:
    put_job_for_tests(
        {
            "id": "bi-phase-1",
            "text": "Hello\n\nWorld",
            "voice_id": "v1",
            "engine_voice_id": "af_heart",
            "model_id": KOKORO_MODEL_ID,
            "status": "running",
            "created_at": "2020-01-01T00:00:00+00:00",
            "started_at": "2020-01-01T00:00:01+00:00",
            "finished_at": None,
            "audio_path": None,
            "error": None,
            "compute_backend": "cpu",
            "device_name": "CPU",
            "word_count": 2,
            "duration_seconds": None,
            "processing_run_id": None,
            "timeline_path": None,
            "word_timestamps": False,
            "bilingual": True,
            "secondary_voice_id": "v2",
            "secondary_engine_voice_id": "af_bella",
            "secondary_model_id": KOKORO_MODEL_ID,
            "secondary_text": None,
            "translate_to": "es",
            "translation": None,
            "phase": "queued",
            "progress": 0.0,
        }
    )
    phases: list[str] = []
    translate_progress: list[float] = []

    def fake_translate(paragraphs, language_code, on_progress=None):
        job = get_job("bi-phase-1")
        assert job is not None
        phases.append(str(job["phase"]))
        total = len(paragraphs)
        out = [f"t-{i}" for i in range(total)]
        for index in range(total):
            value = (index + 1) / total
            translate_progress.append(value)
            if on_progress is not None:
                on_progress(value)
        return out

    def fake_synthesize(*args, **kwargs):
        job = get_job("bi-phase-1")
        assert job is not None
        phases.append(str(job["phase"]))
        on_progress = kwargs.get("on_progress")
        if on_progress is not None:
            on_progress(0.5)
            on_progress(1.0)
        return BilingualResult(
            wav=b"RIFF",
            duration_sec=1.0,
            timeline={"granularity": "word", "sentences": [], "marks": []},
            translation=["t-0", "t-1"],
            primary_text="Hello\n\nWorld",
        )

    tmp = tempfile.mkdtemp()
    try:
        with (
            patch("app.jobs.translate_paragraphs", side_effect=fake_translate),
            patch("app.jobs.synthesize_bilingual", side_effect=fake_synthesize),
            patch("app.jobs.kind_dir", return_value=Path(tmp)),
        ):
            _run_bilingual_job(
                "bi-phase-1",
                text="Hello\n\nWorld",
                model_id=KOKORO_MODEL_ID,
                engine_voice_id="af_heart",
                secondary_model_id=KOKORO_MODEL_ID,
                secondary_engine_voice_id="af_bella",
                secondary_text=None,
                translate_to="es",
                word_timestamps=False,
                device="cpu",
                cancel=threading.Event(),
                on_progress=lambda value: None,
            )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    assert phases == ["translating", "synthesizing"]
    assert translate_progress
    assert all(0.0 <= value <= 1.0 for value in translate_progress)
    assert translate_progress[-1] == 1.0
    assert translate_progress == sorted(translate_progress)
