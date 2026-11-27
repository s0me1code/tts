"""Local disk inventory: byte totals and voice-sample cache listing."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from app.paths import KINDS, data_dir, kind_dir
from app.processing_runs import get_processing_run, list_processed
from app.voice_samples import (
    SAMPLE_KINDS,
    VoiceSampleError,
    sample_filename,
    sample_path,
)


def _dir_bytes(path: Path) -> int:
    if not path.is_dir():
        return 0
    total = 0
    for child in path.rglob("*"):
        if child.is_file():
            try:
                total += child.stat().st_size
            except OSError:
                continue
    return total


def storage_summary() -> dict[str, Any]:
    by_kind = {kind: _dir_bytes(kind_dir(kind)) for kind in KINDS}
    total = sum(by_kind.values())
    return {
        "data_dir": str(data_dir()),
        "total_bytes": total,
        "by_kind": by_kind,
    }


def _file_size(path: Path | None) -> int:
    if path is None or not path.is_file():
        return 0
    try:
        return path.stat().st_size
    except OSError:
        return 0


def list_processed_with_size(*, limit: int = 100) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for run in list_processed(limit=limit):
        audio = run.get("audio_path")
        audio_bytes = _file_size(Path(audio) if isinstance(audio, str) else None)
        timeline = run.get("timeline_path")
        timeline_bytes = _file_size(
            Path(timeline) if isinstance(timeline, str) else None
        )
        items.append(
            {
                **run,
                "size_bytes": audio_bytes + timeline_bytes,
                "audio_bytes": audio_bytes,
            }
        )
    return items


def list_voice_samples() -> list[dict[str, Any]]:
    folder = kind_dir("voice-samples")
    if not folder.is_dir():
        return []
    samples: list[dict[str, Any]] = []
    for path in sorted(folder.glob("*-*.mp3")):
        name = path.name
        if not name.endswith(".mp3"):
            continue
        stem = name[: -len(".mp3")]
        kind = None
        voice_id = None
        for sample_kind in SAMPLE_KINDS:
            suffix = f"-{sample_kind}"
            if stem.endswith(suffix):
                kind = sample_kind
                voice_id = stem[: -len(suffix)]
                break
        if not kind or not voice_id:
            continue
        try:
            mtime = path.stat().st_mtime
        except OSError:
            mtime = 0.0
        samples.append(
            {
                "voice_id": voice_id,
                "kind": kind,
                "filename": name,
                "path": str(path),
                "size_bytes": _file_size(path),
                "modified_at": mtime,
            }
        )
    samples.sort(key=lambda s: float(s["modified_at"]), reverse=True)
    return samples


def delete_voice_sample(voice_id: str, kind: str) -> bool:
    """Remove local cache file only. Does not touch R2/Postgres."""
    try:
        path = sample_path(voice_id, kind)
    except VoiceSampleError as exc:
        raise VoiceSampleError(exc.message) from exc
    if not path.is_file():
        return False
    path.unlink()
    return True


def processed_run_size(run_id: str) -> int | None:
    run = get_processing_run(run_id)
    if run is None:
        return None
    audio = run.get("audio_path")
    timeline = run.get("timeline_path")
    return _file_size(Path(audio) if isinstance(audio, str) else None) + _file_size(
        Path(timeline) if isinstance(timeline, str) else None
    )


# Re-export for callers that want the expected filename shape.
__all__ = [
    "delete_voice_sample",
    "list_processed_with_size",
    "list_voice_samples",
    "processed_run_size",
    "sample_filename",
    "storage_summary",
]
