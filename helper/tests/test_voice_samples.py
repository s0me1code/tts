"""Local voice-samples install + serve."""

from __future__ import annotations

import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.voice_samples import (
    VoiceSampleError,
    install_sample,
    is_installed,
    sample_path,
)


class _AudioHandler(BaseHTTPRequestHandler):
    payload = b"ID3fake-mp3-bytes"

    def do_GET(self) -> None:  # noqa: N802
        self.send_response(200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Content-Length", str(len(self.payload)))
        self.end_headers()
        self.wfile.write(self.payload)

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return


class VoiceSamplesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._httpd = HTTPServer(("127.0.0.1", 0), _AudioHandler)
        cls._thread = threading.Thread(target=cls._httpd.serve_forever, daemon=True)
        cls._thread.start()
        host, port = cls._httpd.server_address
        cls.source_url = f"http://{host}:{port}/sample.mp3"

    @classmethod
    def tearDownClass(cls) -> None:
        cls._httpd.shutdown()
        cls._thread.join(timeout=5)

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        self.client = TestClient(app)
        self.voice_id = "11111111-2222-3333-4444-555555555555"

    def tearDown(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_get_missing_is_404(self) -> None:
        res = self.client.get(f"/voice-samples/{self.voice_id}/processed")
        self.assertEqual(res.status_code, 404)

    def test_bad_kind_rejected(self) -> None:
        res = self.client.get(f"/voice-samples/{self.voice_id}/nope")
        self.assertEqual(res.status_code, 400)

    def test_install_writes_flat_file_and_get_serves(self) -> None:
        res = self.client.post(
            "/voice-samples/install",
            json={
                "voice_id": self.voice_id,
                "kind": "processed",
                "source_url": self.source_url,
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["status"], "installed")
        self.assertEqual(body["cached"], "false")

        path = sample_path(self.voice_id, "processed")
        self.assertTrue(path.is_file())
        self.assertEqual(
            path,
            Path(self._tmp.name)
            / "voice-samples"
            / f"{self.voice_id}-processed.mp3",
        )
        self.assertEqual(path.read_bytes(), _AudioHandler.payload)

        get = self.client.get(f"/voice-samples/{self.voice_id}/processed")
        self.assertEqual(get.status_code, 200)
        self.assertEqual(get.content, _AudioHandler.payload)
        self.assertIn("audio/mpeg", get.headers.get("content-type", ""))

    def test_second_install_is_idempotent(self) -> None:
        first = self.client.post(
            "/voice-samples/install",
            json={
                "voice_id": self.voice_id,
                "kind": "processed",
                "source_url": self.source_url,
            },
        )
        self.assertEqual(first.status_code, 200)
        second = self.client.post(
            "/voice-samples/install",
            json={
                "voice_id": self.voice_id,
                "kind": "processed",
                "source_url": self.source_url,
            },
        )
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json()["cached"], "true")
        self.assertTrue(is_installed(self.voice_id, "processed"))

    def test_reject_non_http_source(self) -> None:
        with self.assertRaises(VoiceSampleError):
            install_sample(self.voice_id, "processed", "file:///etc/passwd")
        res = self.client.post(
            "/voice-samples/install",
            json={
                "voice_id": self.voice_id,
                "kind": "processed",
                "source_url": "file:///etc/passwd",
            },
        )
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
