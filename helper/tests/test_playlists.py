"""Playlist CRUD against helper SQLite."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.local_db import init_db
from app.main import app
from app.playlists import (
    add_playlist_item,
    create_playlist,
    delete_playlist,
    list_playlist_items,
    list_playlists,
    remove_playlist_item,
    reorder_playlist_items,
)
from app.processing_runs import insert_processing_run


class PlaylistTests(unittest.TestCase):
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
            word_count=3,
            duration_seconds=2.5,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Hello there friend",
            audio_path=str(wav),
        )
        wav2 = Path(self._tmp.name) / "b.wav"
        wav2.write_bytes(b"RIFF....WAVE")
        self.run2 = insert_processing_run(
            voice_id="v1",
            model_id="kokoro-82m",
            word_count=1,
            duration_seconds=1.0,
            compute_backend="cpu",
            device_name="CPU",
            status="succeeded",
            text="Second",
            audio_path=str(wav2),
        )

    def tearDown(self) -> None:
        self._tmp.cleanup()
        os.environ.pop("TTS_HELPER_DATA_DIR", None)

    def test_create_add_reorder_delete(self) -> None:
        pl = create_playlist(name="Morning")
        self.assertEqual(pl["name"], "Morning")
        add_playlist_item(pl["id"], self.run["id"])
        add_playlist_item(pl["id"], self.run2["id"])
        items = list_playlist_items(pl["id"])
        assert items is not None
        self.assertEqual([i["run_id"] for i in items], [self.run["id"], self.run2["id"]])

        reordered = reorder_playlist_items(
            pl["id"], [self.run2["id"], self.run["id"]]
        )
        assert reordered is not None
        self.assertEqual(
            [i["run_id"] for i in reordered], [self.run2["id"], self.run["id"]]
        )

        self.assertTrue(remove_playlist_item(pl["id"], self.run["id"]))
        items = list_playlist_items(pl["id"])
        assert items is not None
        self.assertEqual(len(items), 1)
        self.assertTrue(delete_playlist(pl["id"]))
        self.assertEqual(list_playlists(), [])

    def test_http_playlist_flow(self) -> None:
        created = self.client.post("/playlists", json={"name": "Queue"})
        self.assertEqual(created.status_code, 200)
        pid = created.json()["id"]

        added = self.client.post(
            f"/playlists/{pid}/items", json={"run_id": self.run["id"]}
        )
        self.assertEqual(added.status_code, 200)

        listed = self.client.get("/playlists")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["items"][0]["track_count"], 1)

        detail = self.client.get(f"/playlists/{pid}")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.json()["items"]), 1)

        deleted = self.client.delete(f"/playlists/{pid}")
        self.assertEqual(deleted.status_code, 200)


if __name__ == "__main__":
    unittest.main()
