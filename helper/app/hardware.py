"""Detect compute backends and resolve selected device for synthesis."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from app.local_db import db

ComputeBackend = str  # cpu | cuda | rocm | mps


def get_force_cpu() -> bool:
    with db() as conn:
        row = conn.execute(
            "SELECT value FROM preferences WHERE key = 'force_cpu'"
        ).fetchone()
    return bool(row and row["value"] == "1")


def set_force_cpu(enabled: bool) -> None:
    with db() as conn:
        conn.execute(
            """
            INSERT INTO preferences (key, value)
            VALUES ('force_cpu', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            ("1" if enabled else "0",),
        )


def detect_physical_gpus() -> list[dict[str, str]]:
    """PCI display GPUs from sysfs (vendor ids: NVIDIA 10de, AMD 1002)."""
    found: list[dict[str, str]] = []
    pci = Path("/sys/bus/pci/devices")
    if not pci.is_dir():
        return found
    for device in pci.iterdir():
        try:
            class_id = (device / "class").read_text().strip()
            vendor = (device / "vendor").read_text().strip().lower()
        except OSError:
            continue
        if class_id not in {"0x030000", "0x030200"}:
            continue
        if vendor == "0x10de":
            found.append({"vendor": "nvidia", "pci": device.name})
        elif vendor == "0x1002":
            found.append({"vendor": "amd", "pci": device.name})
    return found


def _torch_build_kind() -> str:
    """What GPU stack this Torch wheel was built for."""
    try:
        import torch
    except ImportError:
        return "missing"
    if getattr(torch.version, "hip", None):
        return "rocm"
    if getattr(torch.version, "cuda", None):
        return "cuda"
    return "cpu"


def _probe_torch() -> list[dict[str, str]]:
    available: list[dict[str, str]] = [
        {"compute_backend": "cpu", "device_name": "CPU"}
    ]
    try:
        import torch
    except ImportError:
        return available

    if torch.cuda.is_available():
        name = torch.cuda.get_device_name(0)
        is_rocm = bool(getattr(torch.version, "hip", None))
        backend = "rocm" if is_rocm else "cuda"
        available.append({"compute_backend": backend, "device_name": name})

    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        available.append(
            {"compute_backend": "mps", "device_name": "Apple Silicon GPU"}
        )
    return available


def collect_warnings(
    available: list[dict[str, str]],
    physical: list[dict[str, str]],
) -> list[dict[str, str]]:
    warnings: list[dict[str, str]] = []
    build = _torch_build_kind()
    has_amd = any(g["vendor"] == "amd" for g in physical)
    has_nvidia = any(g["vendor"] == "nvidia" for g in physical)
    torch_gpu = any(d["compute_backend"] in {"cuda", "rocm"} for d in available)

    if has_amd and build == "cuda":
        warnings.append(
            {
                "code": "torch_cuda_on_amd",
                "message": (
                    "AMD GPU detected, but this helper venv has NVIDIA CUDA Torch. "
                    "Run: helper/scripts/ensure-torch.sh"
                ),
            }
        )
    if has_nvidia and build == "rocm":
        warnings.append(
            {
                "code": "torch_rocm_on_nvidia",
                "message": (
                    "NVIDIA GPU detected, but this helper venv has ROCm Torch. "
                    "Run: helper/scripts/ensure-torch.sh"
                ),
            }
        )
    if has_amd and build == "rocm" and not torch_gpu:
        kfd = Path("/dev/kfd")
        if not kfd.exists():
            warnings.append(
                {
                    "code": "kfd_missing",
                    "message": (
                        "AMD GPU present and ROCm Torch installed, but /dev/kfd "
                        "is missing. Load/install the AMD ROCm stack (amdkfd)."
                    ),
                }
            )
        else:
            warnings.append(
                {
                    "code": "rocm_unavailable",
                    "message": (
                        "AMD GPU present and ROCm Torch installed, but Torch "
                        "cannot use the GPU. Check render group membership: "
                        "sudo usermod -aG render,video $USER && re-login"
                    ),
                }
            )
    if has_nvidia and build == "cuda" and not torch_gpu:
        warnings.append(
            {
                "code": "cuda_unavailable",
                "message": (
                    "NVIDIA GPU present and CUDA Torch installed, but "
                    "torch.cuda.is_available() is false. Check drivers / CUDA."
                ),
            }
        )
    if (has_amd or has_nvidia) and build == "cpu":
        warnings.append(
            {
                "code": "torch_cpu_with_gpu",
                "message": (
                    "A discrete GPU is present, but Torch is CPU-only. "
                    "Run: helper/scripts/ensure-torch.sh"
                ),
            }
        )
    return warnings


def resolve_selected(
    available: list[dict[str, str]] | None = None,
    *,
    force_cpu: bool | None = None,
) -> dict[str, str]:
    devices = available if available is not None else _probe_torch()
    prefer_cpu = get_force_cpu() if force_cpu is None else force_cpu
    if prefer_cpu:
        return {"compute_backend": "cpu", "device_name": "CPU"}
    for backend in ("cuda", "rocm", "mps"):
        for row in devices:
            if row["compute_backend"] == backend:
                return dict(row)
    return {"compute_backend": "cpu", "device_name": "CPU"}


def hardware_snapshot() -> dict[str, Any]:
    available = _probe_torch()
    physical = detect_physical_gpus()
    force_cpu = get_force_cpu()
    selected = resolve_selected(available, force_cpu=force_cpu)
    warnings = collect_warnings(available, physical)
    return {
        "available": available,
        "selected": selected,
        "force_cpu": force_cpu,
        "compute_backend": selected["compute_backend"],
        "device_name": selected["device_name"],
        "physical_gpus": physical,
        "torch_build": _torch_build_kind(),
        "warnings": warnings,
    }


def torch_device_for_backend(backend: str) -> str:
    """Map our compute_backend to a string Torch / Kokoro understand."""
    if backend in {"cuda", "rocm"}:
        return "cuda"
    if backend == "mps":
        return "mps"
    return "cpu"
