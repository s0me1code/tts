"""Real filesystem round-trip for the helper data directory."""

import os
import tempfile
import unittest
from pathlib import Path

from app.paths import data_dir, local_db_path, read_file, write_file


class LocalStoreTest(unittest.TestCase):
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

    def test_write_then_read_same_bytes(self) -> None:
        payload = b"chapter one"
        path = write_file("text", "probe.txt", payload)
        self.assertEqual(read_file("text", "probe.txt"), payload)
        self.assertEqual(path.parent, Path(self._tmp.name) / "text")

    def test_local_index_is_sqlite_file_in_the_data_directory(self) -> None:
        self.assertEqual(local_db_path(), Path(self._tmp.name) / "local.db")

    def test_default_directory_is_under_xdg_data_home(self) -> None:
        os.environ.pop("TTS_HELPER_DATA_DIR")
        previous = os.environ.get("XDG_DATA_HOME")
        os.environ["XDG_DATA_HOME"] = self._tmp.name
        try:
            self.assertEqual(data_dir(), Path(self._tmp.name) / "tts-helper")
        finally:
            if previous is None:
                os.environ.pop("XDG_DATA_HOME", None)
            else:
                os.environ["XDG_DATA_HOME"] = previous


if __name__ == "__main__":
    unittest.main()
