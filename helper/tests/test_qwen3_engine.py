"""Unit tests for Qwen3 voice id parsing and job validation (no weight download)."""

from __future__ import annotations

import os
import tempfile
import unittest
from unittest import mock

from app.engines.common import UnknownVoiceError
from app.engines.qwen3 import parse_engine_voice_id
from app.jobs import JobValidationError, enqueue_job, reset_jobs_for_tests
from app.models_registry import QWEN_ALIGNER_MODEL_ID, QWEN_TTS_MODEL_ID


class Qwen3ParseTest(unittest.TestCase):
    def test_parses_german_aiden(self) -> None:
        speaker, language = parse_engine_voice_id("de_Aiden")
        self.assertEqual(speaker, "Aiden")
        self.assertEqual(language, "German")

    def test_parses_chinese_vivian(self) -> None:
        speaker, language = parse_engine_voice_id("zh_Vivian")
        self.assertEqual(speaker, "Vivian")
        self.assertEqual(language, "Chinese")

    def test_rejects_bad_ids(self) -> None:
        for bad in ("af_heart", "de_Nobody", "xx_Aiden", "Aiden"):
            with self.assertRaises(UnknownVoiceError):
                parse_engine_voice_id(bad)


class Qwen3EnqueueTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        reset_jobs_for_tests()

    def tearDown(self) -> None:
        reset_jobs_for_tests()
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_word_timestamps_requires_aligner(self) -> None:
        with self.assertRaises(JobValidationError) as ctx:
            enqueue_job(
                text="Hallo Welt.",
                voice_id="voice-1",
                engine_voice_id="de_Aiden",
                model_id=QWEN_TTS_MODEL_ID,
                word_timestamps=True,
            )
        self.assertIn(QWEN_ALIGNER_MODEL_ID, str(ctx.exception))

    def test_sentence_mode_ok_without_aligner(self) -> None:
        with mock.patch("app.jobs._ensure_worker"):
            job = enqueue_job(
                text="Hallo Welt.",
                voice_id="voice-1",
                engine_voice_id="de_Aiden",
                model_id=QWEN_TTS_MODEL_ID,
                word_timestamps=False,
            )
        self.assertEqual(job["model_id"], QWEN_TTS_MODEL_ID)
        self.assertFalse(job["word_timestamps"])
        self.assertEqual(job["status"], "waiting")


if __name__ == "__main__":
    unittest.main()
