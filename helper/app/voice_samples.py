"""Local curated voice sample cache under voice-samples/."""

from __future__ import annotations

from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from app.paths import kind_dir

SAMPLE_KINDS = frozenset({"processed", "original"})


class VoiceSampleError(Exception):
    def __init__(self, message: str) -> None:
        self.message = message
        super().__init__(message)


def _check_voice_id(voice_id: str) -> None:
    if not voice_id or voice_id in {".", ".."} or "/" in voice_id or "\\" in voice_id:
        raise VoiceSampleError(f"invalid voice_id: {voice_id}")


def _check_kind(kind: str) -> None:
    if kind not in SAMPLE_KINDS:
        raise VoiceSampleError(f"invalid sample kind: {kind}")


def sample_filename(voice_id: str, kind: str) -> str:
    _check_voice_id(voice_id)
    _check_kind(kind)
    return f"{voice_id}-{kind}.mp3"


def sample_path(voice_id: str, kind: str) -> Path:
    return kind_dir("voice-samples") / sample_filename(voice_id, kind)


def is_installed(voice_id: str, kind: str) -> bool:
    return sample_path(voice_id, kind).is_file()


def _validate_source_url(source_url: str) -> None:
    parsed = urlparse(source_url)
    if parsed.scheme not in {"http", "https"}:
        raise VoiceSampleError("source_url must be http or https")
    if not parsed.netloc:
        raise VoiceSampleError("source_url missing host")


def install_sample(voice_id: str, kind: str, source_url: str) -> Path:
    """Download sample from source_url into voice-samples/ if missing."""
    path = sample_path(voice_id, kind)
    if path.is_file():
        return path

    _validate_source_url(source_url)
    path.parent.mkdir(parents=True, exist_ok=True)

    request = Request(
        source_url,
        headers={"Accept": "audio/mpeg,audio/*,*/*"},
        method="GET",
    )
    try:
        with urlopen(request, timeout=120) as response:
            status = getattr(response, "status", None) or response.getcode()
            if status != 200:
                raise VoiceSampleError(f"download failed with status {status}")
            data = response.read()
    except VoiceSampleError:
        raise
    except Exception as exc:  # noqa: BLE001 — surface as install error
        raise VoiceSampleError(f"download failed: {exc}") from exc

    if not data:
        raise VoiceSampleError("download returned empty body")

    tmp = path.with_suffix(".mp3.partial")
    tmp.write_bytes(data)
    tmp.replace(path)
    return path
