"""Local storage inventory: summary, processed sizes, voice-sample clear."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.paths import write_file
from app.processing_runs import delete_processing_run, insert_processing_run
from app.storage import (
    delete_voice_sample,
    list_voice_samples,
    storage_summary,
)
from app.voice_samples import sample_path


class StorageInventoryTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        self.client = TestClient(app)
        self.voice_id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"

    def tearDown(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_summary_reports_kind_bytes(self) -> None:
        write_file("audio", "clip.wav", b"RIFF" + b"\x00" * 100)
        write_file("text", "chapter.txt", b"hello world")
        write_file("models", "weights.bin", b"m" * 50)
        sample_path(self.voice_id, "processed").parent.mkdir(parents=True, exist_ok=True)
        sample_path(self.voice_id, "processed").write_bytes(b"ID3" + b"s" * 40)

        summary = storage_summary()
        self.assertEqual(summary["data_dir"], self._tmp.name)
        self.assertGreater(summary["by_kind"]["audio"], 0)
        self.assertGreater(summary["by_kind"]["text"], 0)
        self.assertGreater(summary["by_kind"]["models"], 0)
        self.assertGreater(summary["by_kind"]["voice-samples"], 0)
        self.assertEqual(
            summary["total_bytes"],
            sum(summary["by_kind"].values()),
        )

        res = self.client.get("/storage/summary")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIn("by_kind", body)
        self.assertIn("voice-samples", body["by_kind"])

    def test_processed_list_includes_size_and_delete_removes_files(self) -> None:
        audio = write_file("audio", "run-audio.wav", b"RIFF" + b"\x00" * 80)
        run = insert_processing_run(
            voice_id="voice-storage",
            model_id="kokoro-82m",
            word_count=10,
            duration_seconds=1.2,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="hello storage",
            audio_path=str(audio),
        )
        listed = self.client.get("/storage/processed")
        self.assertEqual(listed.status_code, 200)
        items = listed.json()["items"]
        match = next((i for i in items if i["id"] == run["id"]), None)
        self.assertIsNotNone(match)
        assert match is not None
        self.assertGreaterEqual(match["size_bytes"], 80)

        self.assertTrue(delete_processing_run(run["id"]))
        self.assertFalse(Path(audio).is_file())

    def test_list_and_clear_voice_sample_keeps_catalog_keys_unrelated(self) -> None:
        path = sample_path(self.voice_id, "processed")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"ID3local-sample")
        samples = list_voice_samples()
        self.assertEqual(len(samples), 1)
        self.assertEqual(samples[0]["voice_id"], self.voice_id)
        self.assertEqual(samples[0]["kind"], "processed")
        self.assertEqual(samples[0]["filename"], f"{self.voice_id}-processed.mp3")

        listed = self.client.get("/storage/voice-samples")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()["items"]), 1)

        removed = self.client.delete(
            f"/storage/voice-samples/{self.voice_id}/processed"
        )
        self.assertEqual(removed.status_code, 200)
        self.assertFalse(path.is_file())
        self.assertEqual(list_voice_samples(), [])

        # Clearing local cache must not require or touch Postgres/R2 —
        # reinstall path still works via install API with a source URL later.
        missing = self.client.delete(
            f"/storage/voice-samples/{self.voice_id}/processed"
        )
        self.assertEqual(missing.status_code, 404)

    def test_delete_bad_kind_rejected(self) -> None:
        res = self.client.delete(
            f"/storage/voice-samples/{self.voice_id}/nope"
        )
        self.assertEqual(res.status_code, 400)

    def test_unit_delete_voice_sample(self) -> None:
        path = sample_path(self.voice_id, "original")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"ID3orig")
        self.assertTrue(delete_voice_sample(self.voice_id, "original"))
        self.assertFalse(path.is_file())
        self.assertFalse(delete_voice_sample(self.voice_id, "original"))
