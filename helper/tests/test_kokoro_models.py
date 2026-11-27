"""Real install / uninstall / synthesize for Kokoro-82M."""

from __future__ import annotations

import os
import tempfile
import unittest

from app.engines.kokoro import UnknownVoiceError, synthesize
from app.models_registry import (
    KOKORO_MODEL_ID,
    ModelNotInstalledError,
    install_model,
    is_installed,
    list_installed,
    uninstall_model,
)
from app.paths import model_dir


class KokoroModelTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = cls._tmp.name

    @classmethod
    def tearDownClass(cls) -> None:
        if cls._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = cls._previous
        cls._tmp.cleanup()

    def test_01_not_installed_before_install(self) -> None:
        uninstall_model(KOKORO_MODEL_ID)
        self.assertFalse(is_installed(KOKORO_MODEL_ID))
        self.assertNotIn(
            KOKORO_MODEL_ID,
            [row["model_id"] for row in list_installed()],
        )

    def test_02_install_downloads_into_models_and_registers(self) -> None:
        path = install_model(KOKORO_MODEL_ID)
        self.assertTrue(path.is_dir())
        self.assertEqual(path, model_dir(KOKORO_MODEL_ID))
        self.assertTrue((path / "kokoro-v1_0.pth").is_file())
        self.assertTrue((path / "voices" / "af_heart.pt").is_file())
        self.assertTrue(is_installed(KOKORO_MODEL_ID))
        self.assertIn(
            KOKORO_MODEL_ID,
            [row["model_id"] for row in list_installed()],
        )

    def test_03_second_install_is_idempotent(self) -> None:
        first = install_model(KOKORO_MODEL_ID)
        second = install_model(KOKORO_MODEL_ID)
        self.assertEqual(first, second)
        self.assertTrue(is_installed(KOKORO_MODEL_ID))

    def test_04_synthesize_writes_audio(self) -> None:
        out = synthesize("Hello from Kokoro.", "af_heart", outfile_name="probe.wav")
        self.assertTrue(out.path.is_file())
        self.assertGreater(out.path.stat().st_size, 1000)
        self.assertEqual(out.path.parent.name, "audio")
        self.assertIn(out.timeline.get("granularity"), {"word", "sentence"})
        self.assertTrue(out.timeline_path and out.timeline_path.is_file())

    def test_05_unknown_voice_fails_clearly(self) -> None:
        with self.assertRaises(UnknownVoiceError) as ctx:
            synthesize("Hello", "af_not_a_real_voice")
        self.assertIn("af_not_a_real_voice", str(ctx.exception))

    def test_06_missing_model_fails_with_installable_error(self) -> None:
        uninstall_model(KOKORO_MODEL_ID)
        with self.assertRaises(ModelNotInstalledError) as ctx:
            synthesize("Hello", "af_heart")
        self.assertEqual(ctx.exception.model_id, KOKORO_MODEL_ID)

    def test_07_uninstall_removes_files_and_registry(self) -> None:
        install_model(KOKORO_MODEL_ID)
        uninstall_model(KOKORO_MODEL_ID)
        self.assertFalse(model_dir(KOKORO_MODEL_ID).exists())
        self.assertFalse(is_installed(KOKORO_MODEL_ID))
        self.assertNotIn(
            KOKORO_MODEL_ID,
            [row["model_id"] for row in list_installed()],
        )


if __name__ == "__main__":
    unittest.main()
