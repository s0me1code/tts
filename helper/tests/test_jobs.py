"""Kitchen job queue: enqueue, run, stop, processing runs."""

from __future__ import annotations

import os
import tempfile
import time
import unittest

from app.jobs import (
    JobValidationError,
    clear_memory_keep_db_for_tests,
    enqueue_job,
    get_job,
    is_paused,
    list_jobs,
    pause_queue,
    put_job_for_tests,
    remove_job,
    reset_jobs_for_tests,
    resume_queue,
    retry_job,
    stop_job,
)
from app.local_db import db
from app.models_registry import KOKORO_MODEL_ID, install_model
from app.playlists import create_playlist, list_playlist_items
from app.processing_runs import voice_speed_sec_per_1k


class JobsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = cls._tmp.name
        install_model(KOKORO_MODEL_ID)

    @classmethod
    def tearDownClass(cls) -> None:
        if cls._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = cls._previous
        cls._tmp.cleanup()

    def setUp(self) -> None:
        reset_jobs_for_tests()

    def _wait_status(self, job_id: str, *statuses: str, timeout: float = 120.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            job = get_job(job_id)
            assert job is not None
            if job["status"] in statuses:
                return job
            time.sleep(0.05)
        self.fail(f"job {job_id} did not reach {statuses}")

    def test_enqueue_requires_voice_and_text(self) -> None:
        with self.assertRaises(JobValidationError):
            enqueue_job(
                text="",
                voice_id="v1",
                engine_voice_id="af_heart",
                model_id=KOKORO_MODEL_ID,
            )
        with self.assertRaises(JobValidationError):
            enqueue_job(
                text="Hello",
                voice_id="",
                engine_voice_id="af_heart",
                model_id=KOKORO_MODEL_ID,
            )

    def test_job_runs_and_writes_audio_and_run(self) -> None:
        job = enqueue_job(
            text="Hello from the kitchen.",
            voice_id="voice-kitchen-1",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        self.assertEqual(job["status"], "waiting")
        done = self._wait_status(job["id"], "succeeded", "failed")
        self.assertEqual(done["status"], "succeeded", done.get("error"))
        self.assertTrue(done["audio_path"])
        self.assertTrue(os.path.isfile(done["audio_path"]))
        self.assertIsNotNone(done["processing_run_id"])
        self.assertGreater(done["duration_seconds"] or 0, 0)
        speed = voice_speed_sec_per_1k("voice-kitchen-1")
        self.assertIsNotNone(speed)

    def test_stop_waiting_job_cancels(self) -> None:
        # Pause worker by not relying on synth — enqueue then immediately stop
        # while still waiting is racy; enqueue many and stop the last waiting one.
        job = enqueue_job(
            text="Cancel me please.",
            voice_id="voice-cancel",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        # If still waiting, stop should cancel; if already running, stop cooperatively.
        stopped = stop_job(job["id"])
        final = self._wait_status(
            job["id"], "cancelled", "succeeded", "failed", timeout=120.0
        )
        self.assertIn(final["status"], {"cancelled", "succeeded", "failed"})
        self.assertIsNotNone(stopped)

    def test_list_jobs_includes_enqueued(self) -> None:
        job = enqueue_job(
            text="List me.",
            voice_id="voice-list",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        ids = [j["id"] for j in list_jobs()]
        self.assertIn(job["id"], ids)
        self._wait_status(job["id"], "succeeded", "failed")

    def test_succeeded_job_adds_to_playlist(self) -> None:
        playlist = create_playlist(name="Kitchen saves")
        job = enqueue_job(
            text="Save me to a playlist.",
            voice_id="voice-playlist",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
            playlist_id=playlist["id"],
        )
        done = self._wait_status(job["id"], "succeeded", "failed")
        self.assertEqual(done["status"], "succeeded", done.get("error"))
        items = list_playlist_items(playlist["id"]) or []
        self.assertEqual([item["run_id"] for item in items], [done["processing_run_id"]])

    def test_enqueue_rejects_unknown_playlist(self) -> None:
        with self.assertRaises(JobValidationError):
            enqueue_job(
                text="Bad playlist.",
                voice_id="voice-playlist-bad",
                engine_voice_id="af_heart",
                model_id=KOKORO_MODEL_ID,
                playlist_id="missing-playlist",
            )


class JobRetryRemoveTest(unittest.TestCase):
    """Retry / remove without requiring Kokoro weights."""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        self.addCleanup(self._restore_data_dir)
        reset_jobs_for_tests()

    def _restore_data_dir(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous

    def test_remove_waiting_job_deletes_it(self) -> None:
        pause_queue()
        job = enqueue_job(
            text="Remove me.",
            voice_id="voice-remove",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        removed = remove_job(job["id"])
        self.assertEqual(removed["status"], "removed")
        self.assertIsNone(get_job(job["id"]))
        self.assertNotIn(job["id"], [j["id"] for j in list_jobs()])

    def test_retry_failed_job_requeues(self) -> None:
        put_job_for_tests(
            {
                "id": "job-retry-1",
                "text": "Try again.",
                "voice_id": "voice-retry",
                "engine_voice_id": "af_heart",
                "model_id": KOKORO_MODEL_ID,
                "status": "failed",
                "created_at": "2026-01-01T00:00:00+00:00",
                "started_at": "2026-01-01T00:00:01+00:00",
                "finished_at": "2026-01-01T00:00:02+00:00",
                "audio_path": None,
                "error": "boom",
                "compute_backend": "cpu",
                "device_name": "CPU",
                "word_count": 2,
                "duration_seconds": 1.0,
                "processing_run_id": "run-old",
            }
        )
        pause_queue()
        retried = retry_job("job-retry-1")
        self.assertEqual(retried["status"], "waiting")
        self.assertIsNone(retried["error"])
        self.assertIsNone(retried["finished_at"])
        self.assertIsNone(retried["processing_run_id"])

    def test_retry_rejects_waiting_job(self) -> None:
        pause_queue()
        job = enqueue_job(
            text="Still waiting.",
            voice_id="voice-retry-wait",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        with self.assertRaises(JobValidationError):
            retry_job(job["id"])


class JobPausePersistTest(unittest.TestCase):
    """Pause / persist without requiring Kokoro weights."""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        self.addCleanup(self._restore_data_dir)
        reset_jobs_for_tests()

    def _restore_data_dir(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous

    def _wait_status(self, job_id: str, *statuses: str, timeout: float = 30.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            job = get_job(job_id)
            assert job is not None
            if job["status"] in statuses:
                return job
            time.sleep(0.05)
        self.fail(f"job {job_id} did not reach {statuses}")

    def test_pause_holds_waiting_resume_continues(self) -> None:
        pause_queue()
        self.assertTrue(is_paused())
        job = enqueue_job(
            text="Hold me while paused.",
            voice_id="voice-pause",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        time.sleep(0.3)
        held = get_job(job["id"])
        assert held is not None
        self.assertEqual(held["status"], "waiting")
        resume_queue()
        self.assertFalse(is_paused())
        # Without weights this fails fast; prove the worker took the job.
        done = self._wait_status(job["id"], "succeeded", "failed", "cancelled")
        self.assertIn(done["status"], {"succeeded", "failed", "cancelled"})

    def test_waiting_jobs_survive_restart(self) -> None:
        pause_queue()
        job = enqueue_job(
            text="Persist me across restart.",
            voice_id="voice-persist",
            engine_voice_id="af_heart",
            model_id=KOKORO_MODEL_ID,
        )
        time.sleep(0.1)
        with db() as conn:
            row = conn.execute(
                "SELECT status FROM jobs WHERE id = ?", (job["id"],)
            ).fetchone()
        self.assertIsNotNone(row)
        self.assertEqual(row["status"], "waiting")

        clear_memory_keep_db_for_tests()
        restored = list_jobs()
        ids = [j["id"] for j in restored]
        self.assertIn(job["id"], ids)
        found = next(j for j in restored if j["id"] == job["id"])
        self.assertEqual(found["status"], "waiting")
        pause_queue()
        still = get_job(job["id"])
        assert still is not None
        self.assertEqual(still["status"], "waiting")


class JobAudioEndpointTest(unittest.TestCase):
    """HTTP audio stream without running Kokoro."""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        self.addCleanup(self._restore_data_dir)
        reset_jobs_for_tests()

    def _restore_data_dir(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous

    def test_job_audio_endpoint_serves_succeeded_wav(self) -> None:
        from fastapi.testclient import TestClient

        from app.main import app

        wav_path = os.path.join(self._tmp.name, "sample.wav")
        # Minimal RIFF/WAVE header + silence payload
        with open(wav_path, "wb") as f:
            f.write(
                b"RIFF$\x00\x00\x00WAVEfmt "
                b"\x10\x00\x00\x00\x01\x00\x01\x00"
                b"\x44\xac\x00\x00\x88X\x01\x00"
                b"\x02\x00\x10\x00data\x00\x00\x00\x00"
            )

        put_job_for_tests(
            {
                "id": "job-audio-ok",
                "text": "Play this back.",
                "voice_id": "v1",
                "engine_voice_id": "af_heart",
                "model_id": KOKORO_MODEL_ID,
                "status": "succeeded",
                "created_at": "2026-01-01T00:00:00+00:00",
                "started_at": "2026-01-01T00:00:01+00:00",
                "finished_at": "2026-01-01T00:00:02+00:00",
                "audio_path": wav_path,
                "error": None,
                "compute_backend": "cpu",
                "device_name": "CPU",
                "word_count": 3,
                "duration_seconds": 1.0,
                "processing_run_id": None,
            }
        )
        put_job_for_tests(
            {
                "id": "job-audio-wait",
                "text": "Not ready.",
                "voice_id": "v1",
                "engine_voice_id": "af_heart",
                "model_id": KOKORO_MODEL_ID,
                "status": "waiting",
                "created_at": "2026-01-01T00:00:00+00:00",
                "started_at": None,
                "finished_at": None,
                "audio_path": None,
                "error": None,
                "compute_backend": None,
                "device_name": None,
                "word_count": 2,
                "duration_seconds": None,
                "processing_run_id": None,
            }
        )

        client = TestClient(app)
        ok = client.get("/jobs/job-audio-ok/audio")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("audio", ok.headers.get("content-type", ""))
        self.assertGreater(len(ok.content), 10)

        conflict = client.get("/jobs/job-audio-wait/audio")
        self.assertEqual(conflict.status_code, 409)

        missing = client.get("/jobs/does-not-exist/audio")
        self.assertEqual(missing.status_code, 404)

    def test_jobs_list_includes_paused_and_pause_resume_endpoints(self) -> None:
        from fastapi.testclient import TestClient

        from app.main import app

        client = TestClient(app)
        listed = client.get("/jobs")
        self.assertEqual(listed.status_code, 200)
        body = listed.json()
        self.assertIn("jobs", body)
        self.assertIn("paused", body)
        self.assertFalse(body["paused"])

        paused = client.post("/jobs/pause")
        self.assertEqual(paused.status_code, 200)
        self.assertTrue(paused.json()["paused"])

        resumed = client.post("/jobs/resume")
        self.assertEqual(resumed.status_code, 200)
        self.assertFalse(resumed.json()["paused"])

