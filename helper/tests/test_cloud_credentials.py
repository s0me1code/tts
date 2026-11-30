"""Cloud BYO credential store."""

from __future__ import annotations

import os
import tempfile
import unittest

from app.cloud_credentials import (
    clear_cloud_credentials,
    cloud_model_ready,
    ensure_cloud_credentials_table,
    get_cloud_credentials,
    list_cloud_credential_status,
    set_cloud_credentials,
)
from app.models_registry import AZURE_MODEL_ID, is_installed


class CloudCredentialsTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        ensure_cloud_credentials_table()
        clear_cloud_credentials("azure")

    def tearDown(self) -> None:
        clear_cloud_credentials("azure")
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_set_get_and_ready(self) -> None:
        self.assertFalse(cloud_model_ready(AZURE_MODEL_ID))
        self.assertFalse(is_installed(AZURE_MODEL_ID))
        set_cloud_credentials(
            "azure",
            {"speech_key": "test-key", "speech_region": "westeurope"},
        )
        creds = get_cloud_credentials("azure")
        assert creds is not None
        self.assertEqual(creds["speech_key"], "test-key")
        self.assertTrue(cloud_model_ready(AZURE_MODEL_ID))
        self.assertTrue(is_installed(AZURE_MODEL_ID))
        status = list_cloud_credential_status()
        azure = next(s for s in status if s["provider"] == "azure")
        self.assertTrue(azure["configured"])


if __name__ == "__main__":
    unittest.main()
