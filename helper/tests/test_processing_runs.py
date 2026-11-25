"""ProcessingRun persistence and speed averages."""

from __future__ import annotations

import os
import tempfile
import unittest

from app.processing_runs import (
    insert_processing_run,
    list_processed,
    voice_speed_sec_per_1k,
)


class ProcessingRunsTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name

    def tearDown(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_succeeded_run_persists_fields(self) -> None:
        row = insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=100,
            duration_seconds=2.5,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Hello kitchen.",
            audio_path="/tmp/fake.wav",
        )
        self.assertEqual(row["voice_id"], "voice-1")
        self.assertEqual(row["model_id"], "kokoro-82m")
        self.assertEqual(row["word_count"], 100)
        self.assertEqual(row["duration_seconds"], 2.5)
        self.assertEqual(row["compute_backend"], "cpu")
        self.assertEqual(row["device_name"], "CPU")
        self.assertEqual(row["status"], "succeeded")
        self.assertEqual(row["text"], "Hello kitchen.")
        self.assertEqual(row["audio_path"], "/tmp/fake.wav")
        self.assertTrue(row["started_at"])
        self.assertTrue(row["finished_at"])

    def test_list_processed_only_succeeded_with_audio(self) -> None:
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=10,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Old",
            audio_path="/tmp/old.wav",
            finished_at="2026-01-01T00:00:00+00:00",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=10,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="New",
            audio_path="/tmp/new.wav",
            finished_at="2026-01-02T00:00:00+00:00",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=10,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="failed",
            text="Fail",
            audio_path="/tmp/fail.wav",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=10,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="No audio",
            audio_path=None,
        )
        items = list_processed(limit=20)
        self.assertEqual([i["text"] for i in items], ["New", "Old"])

    def test_processed_audio_endpoint(self) -> None:
        from fastapi.testclient import TestClient

        from app.main import app

        wav_path = os.path.join(self._tmp.name, "clip.wav")
        with open(wav_path, "wb") as f:
            f.write(
                b"RIFF$\x00\x00\x00WAVEfmt "
                b"\x10\x00\x00\x00\x01\x00\x01\x00"
                b"\x44\xac\x00\x00\x88X\x01\x00"
                b"\x02\x00\x10\x00data\x00\x00\x00\x00"
            )
        ok_run = insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=3,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Play me",
            audio_path=wav_path,
        )
        bad_run = insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=3,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="failed",
            text="Nope",
            audio_path=wav_path,
        )

        client = TestClient(app)
        listed = client.get("/processed")
        self.assertEqual(listed.status_code, 200)
        body = listed.json()
        self.assertEqual(len(body["items"]), 1)
        self.assertEqual(body["items"][0]["id"], ok_run["id"])

        audio = client.get(f"/processed/{ok_run['id']}/audio")
        self.assertEqual(audio.status_code, 200)
        self.assertIn("audio", audio.headers.get("content-type", ""))

        conflict = client.get(f"/processed/{bad_run['id']}/audio")
        self.assertEqual(conflict.status_code, 409)

        missing = client.get("/processed/does-not-exist/audio")
        self.assertEqual(missing.status_code, 404)

    def test_failed_and_cancelled_excluded_from_speed(self) -> None:
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=100,
            duration_seconds=10.0,
            compute_backend="cpu",
            device_name="CPU",
            status="failed",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=100,
            duration_seconds=10.0,
            compute_backend="cpu",
            device_name="CPU",
            status="cancelled",
        )
        self.assertIsNone(voice_speed_sec_per_1k("voice-1"))

    def test_speed_formula_succeeded_only(self) -> None:
        # 5 seconds for 1000 words => 5 sec/1k
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=500,
            duration_seconds=2.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=500,
            duration_seconds=3.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
        )
        speed = voice_speed_sec_per_1k("voice-1")
        self.assertIsNotNone(speed)
        self.assertAlmostEqual(speed or 0, 5.0, places=5)

    def test_speed_filter_by_backend(self) -> None:
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=1000,
            duration_seconds=10.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
        )
        insert_processing_run(
            voice_id="voice-1",
            model_id="kokoro-82m",
            word_count=1000,
            duration_seconds=2.0,
            compute_backend="cuda",
            device_name="NVIDIA Fake",
            status="succeeded",
        )
        self.assertAlmostEqual(
            voice_speed_sec_per_1k("voice-1", compute_backend="cpu") or 0,
            10.0,
            places=5,
        )
        self.assertAlmostEqual(
            voice_speed_sec_per_1k("voice-1", compute_backend="cuda") or 0,
            2.0,
            places=5,
        )
