"""YouTube export enqueue validation (no ffmpeg / no Google)."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

from app.local_db import init_db
from app.main import app
from app.playlists import add_playlist_item, create_playlist
from app.processing_runs import insert_processing_run
from app import youtube_export


class YoutubeExportApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        init_db()
        self.client = TestClient(app)
        wav = Path(self._tmp.name) / "a.wav"
        wav.write_bytes(b"RIFF....WAVE")
        self.run = insert_processing_run(
            voice_id="v1",
            model_id="kokoro-82m",
            word_count=2,
            duration_seconds=1.5,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Hello world",
            audio_path=str(wav),
        )
        self.playlist = create_playlist(name="Export me")
        add_playlist_item(self.playlist["id"], self.run["id"])

    def tearDown(self) -> None:
        self._tmp.cleanup()
        os.environ.pop("TTS_HELPER_DATA_DIR", None)

    def test_auth_status_unconfigured(self) -> None:
        res = self.client.get("/youtube/auth")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertFalse(body["configured"])
        self.assertFalse(body["connected"])
        self.assertIsNotNone(body["hint"])

    def test_style_default(self) -> None:
        res = self.client.get("/youtube/style-default")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["style"]["width"], 1920)

    def test_enqueue_requires_youtube_connection(self) -> None:
        res = self.client.post(
            "/youtube/exports",
            json={
                "playlist_id": self.playlist["id"],
                "run_ids": [self.run["id"]],
                "title": "Test upload",
                "style": {"backgroundColor": "#111111"},
            },
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("not connected", res.json()["detail"].lower())

    def test_enqueue_rejects_empty_runs(self) -> None:
        res = self.client.post(
            "/youtube/exports",
            json={"run_ids": [], "title": "Nope"},
        )
        self.assertEqual(res.status_code, 422)

    def test_enqueue_when_connected(self) -> None:
        with mock.patch.object(youtube_export.youtube_auth, "is_connected", return_value=True):
            export = youtube_export.enqueue_export(
                playlist_id=self.playlist["id"],
                run_ids=[self.run["id"]],
                style={"backgroundColor": "#010203"},
                title="Connected export",
            )
        self.assertEqual(export["status"], "waiting")
        self.assertEqual(export["title"], "Connected export")
        got = youtube_export.get_export(export["id"])
        assert got is not None
        self.assertEqual(got["run_ids"], [self.run["id"]])
        cancelled = youtube_export.cancel_export(export["id"])
        assert cancelled is not None
        self.assertEqual(cancelled["status"], "cancelled")


if __name__ == "__main__":
    unittest.main()
