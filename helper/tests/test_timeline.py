"""Unit tests for timeline split + JSON shape (no Kokoro required)."""

from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path

from app.processing_runs import (
    delete_processing_run,
    insert_processing_run,
    read_timeline,
)
from app.timeline import Mark, PartSpan, Timeline, split_sentences


class TimelineUnitTests(unittest.TestCase):
    def test_split_sentences(self) -> None:
        spans = split_sentences("Hello world. Next one!")
        self.assertEqual(len(spans), 2)
        self.assertEqual(spans[0], (0, 12))
        text = "Hello world. Next one!"
        self.assertEqual(text[spans[1][0] : spans[1][1]], "Next one!")

    def test_timeline_json_shape(self) -> None:
        timeline = Timeline(granularity="word")
        timeline.parts.append(PartSpan(start=0.0, end=1.2345))
        timeline.marks.append(Mark(0, 0.1, 0.4567, 0, 5))
        data = timeline.to_json()
        self.assertEqual(data["granularity"], "word")
        self.assertEqual(data["parts"][0]["end"], 1.234)
        self.assertEqual(data["marks"][0]["charStart"], 0)
        self.assertEqual(data["marks"][0]["end"], 0.457)


class TimelinePersistenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        from app.local_db import init_db

        init_db()

    def tearDown(self) -> None:
        self._tmp.cleanup()
        os.environ.pop("TTS_HELPER_DATA_DIR", None)

    def test_read_and_delete_timeline(self) -> None:
        audio = Path(self._tmp.name) / "clip.wav"
        audio.write_bytes(b"RIFF....WAVE")
        timeline_path = Path(self._tmp.name) / "clip.timeline.json"
        payload = {
            "granularity": "sentence",
            "parts": [{"start": 0, "end": 1}],
            "marks": [
                {
                    "part": 0,
                    "start": 0,
                    "end": 1,
                    "charStart": 0,
                    "charEnd": 5,
                }
            ],
        }
        timeline_path.write_text(json.dumps(payload), encoding="utf-8")
        run = insert_processing_run(
            voice_id="v1",
            model_id="kokoro-82m",
            word_count=2,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Hello",
            audio_path=str(audio),
            timeline_path=str(timeline_path),
        )
        loaded = read_timeline(run["id"])
        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded["granularity"], "sentence")

        self.assertTrue(delete_processing_run(run["id"]))
        self.assertFalse(audio.exists())
        self.assertFalse(timeline_path.exists())
        self.assertIsNone(read_timeline(run["id"]))


if __name__ == "__main__":
    unittest.main()
