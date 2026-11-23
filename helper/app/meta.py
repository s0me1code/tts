"""Helper identity: channel + version (dev uvicorn vs packaged prod)."""

from __future__ import annotations

import os
import sys
from pathlib import Path


def _version_file() -> Path:
    if getattr(sys, "frozen", False):
        # PyInstaller onefile extracts to _MEIPASS; also check next to binary.
        meipass = Path(getattr(sys, "_MEIPASS", ""))
        beside = Path(sys.executable).resolve().parent / "VERSION"
        for candidate in (meipass / "VERSION", beside):
            if candidate.is_file():
                return candidate
    return Path(__file__).resolve().parent.parent / "VERSION"


def helper_version() -> str:
    env = os.environ.get("HELPER_VERSION")
    if env:
        return env.strip()
    path = _version_file()
    try:
        return path.read_text(encoding="utf-8").strip() or "0.0.0"
    except OSError:
        return "0.0.0"


def helper_channel() -> str:
    """prod for frozen installs; dev for plain uvicorn unless overridden."""
    env = os.environ.get("HELPER_CHANNEL")
    if env in ("prod", "dev"):
        return env
    if getattr(sys, "frozen", False):
        return "prod"
    return "dev"
