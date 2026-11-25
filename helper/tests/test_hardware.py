"""Hardware detection and force_cpu preference."""

from __future__ import annotations

import os
import tempfile
import unittest

from app.hardware import (
    collect_warnings,
    get_force_cpu,
    hardware_snapshot,
    resolve_selected,
    set_force_cpu,
)


class HardwareTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._previous = os.environ.get("TTS_HELPER_DATA_DIR")
        os.environ["TTS_HELPER_DATA_DIR"] = self._tmp.name
        set_force_cpu(False)

    def tearDown(self) -> None:
        if self._previous is None:
            os.environ.pop("TTS_HELPER_DATA_DIR", None)
        else:
            os.environ["TTS_HELPER_DATA_DIR"] = self._previous
        self._tmp.cleanup()

    def test_snapshot_includes_backend_fields(self) -> None:
        snap = hardware_snapshot()
        self.assertIn("available", snap)
        self.assertIn("selected", snap)
        self.assertIn("force_cpu", snap)
        self.assertIn("compute_backend", snap)
        self.assertIn("device_name", snap)
        self.assertTrue(
            any(d["compute_backend"] == "cpu" for d in snap["available"])
        )
        self.assertIn(
            snap["compute_backend"], {"cpu", "cuda", "rocm", "mps"}
        )

    def test_force_cpu_selects_cpu(self) -> None:
        available = [
            {"compute_backend": "cpu", "device_name": "CPU"},
            {"compute_backend": "cuda", "device_name": "NVIDIA Fake"},
        ]
        set_force_cpu(True)
        self.assertTrue(get_force_cpu())
        selected = resolve_selected(available, force_cpu=True)
        self.assertEqual(selected["compute_backend"], "cpu")

    def test_no_gpu_selects_cpu(self) -> None:
        available = [{"compute_backend": "cpu", "device_name": "CPU"}]
        selected = resolve_selected(available, force_cpu=False)
        self.assertEqual(selected["compute_backend"], "cpu")

    def test_prefers_cuda_when_available(self) -> None:
        available = [
            {"compute_backend": "cpu", "device_name": "CPU"},
            {"compute_backend": "cuda", "device_name": "NVIDIA Fake"},
        ]
        selected = resolve_selected(available, force_cpu=False)
        self.assertEqual(selected["compute_backend"], "cuda")
        self.assertEqual(selected["device_name"], "NVIDIA Fake")

    def test_snapshot_includes_warnings_field(self) -> None:
        snap = hardware_snapshot()
        self.assertIn("warnings", snap)
        self.assertIsInstance(snap["warnings"], list)
        self.assertIn("torch_build", snap)
        self.assertIn("physical_gpus", snap)

    def test_warns_when_cuda_torch_on_amd_gpu(self) -> None:
        import app.hardware as hardware

        original = hardware._torch_build_kind
        hardware._torch_build_kind = lambda: "cuda"  # type: ignore[assignment]
        try:
            warnings = collect_warnings(
                available=[{"compute_backend": "cpu", "device_name": "CPU"}],
                physical=[{"vendor": "amd", "pci": "0000:03:00.0"}],
            )
            codes = {w["code"] for w in warnings}
            self.assertIn("torch_cuda_on_amd", codes)
            self.assertTrue(
                any("ensure-torch.sh" in w["message"] for w in warnings)
            )
        finally:
            hardware._torch_build_kind = original  # type: ignore[assignment]
