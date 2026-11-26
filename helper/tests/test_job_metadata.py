"""Job metadata fields without requiring model install."""

from __future__ import annotations

import os
import tempfile
import unittest

from app.jobs import enqueue_job, reset_jobs_for_tests, stop_job


class JobMetadataTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        reset_jobs_for_tests()

    def tearDown(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_enqueue_stores_source_metadata(self) -> None:
        job = enqueue_job(
            text="Chapter text",
            voice_id="voice-kitchen-1",
            engine_voice_id="af_heart",
            model_id="kokoro-82m",
            source_id="novel-phoenix",
            saved_pick_id="pick-shadow",
            chapter=12,
        )
        self.assertEqual(job["source_id"], "novel-phoenix")
        self.assertEqual(job["saved_pick_id"], "pick-shadow")
        self.assertEqual(job["chapter"], 12)
        stop_job(job["id"])


if __name__ == "__main__":
    unittest.main()
