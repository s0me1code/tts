"""YouTube caption export queue (separate from TTS jobs)."""

from __future__ import annotations

import json
import shutil
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.local_db import db
from app.paths import kind_dir
from app.playlists import get_playlist
from app.processing_runs import get_processing_run, read_timeline
from app.caption_style import normalize_style
from app.video_render import VideoRenderError, render_caption_video
from app import youtube_auth

_lock = threading.RLock()
_exports: dict[str, dict[str, Any]] = {}
_cancel_flags: dict[str, threading.Event] = {}
_worker_started = False


class ExportValidationError(ValueError):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_public(row: dict[str, Any]) -> dict[str, Any]:
    run_ids_raw = row.get("run_ids") or "[]"
    try:
        run_ids = json.loads(run_ids_raw) if isinstance(run_ids_raw, str) else run_ids_raw
    except json.JSONDecodeError:
        run_ids = []
    style_raw = row.get("style_json") or "{}"
    try:
        style = json.loads(style_raw) if isinstance(style_raw, str) else style_raw
    except json.JSONDecodeError:
        style = {}
    return {
        "id": row["id"],
        "playlist_id": row.get("playlist_id"),
        "run_ids": run_ids if isinstance(run_ids, list) else [],
        "style": style if isinstance(style, dict) else {},
        "title": row.get("title") or "",
        "description": row.get("description") or "",
        "status": row.get("status") or "waiting",
        "progress": float(row.get("progress") or 0),
        "error": row.get("error"),
        "video_path": row.get("video_path"),
        "youtube_video_id": row.get("youtube_video_id"),
        "youtube_url": row.get("youtube_url"),
        "created_at": row.get("created_at"),
        "started_at": row.get("started_at"),
        "finished_at": row.get("finished_at"),
    }


def _persist(export: dict[str, Any]) -> None:
    with db() as conn:
        conn.execute(
            """
            INSERT INTO youtube_exports (
                id, playlist_id, run_ids, style_json, title, description,
                status, progress, error, video_path, youtube_video_id,
                youtube_url, created_at, started_at, finished_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                playlist_id=excluded.playlist_id,
                run_ids=excluded.run_ids,
                style_json=excluded.style_json,
                title=excluded.title,
                description=excluded.description,
                status=excluded.status,
                progress=excluded.progress,
                error=excluded.error,
                video_path=excluded.video_path,
                youtube_video_id=excluded.youtube_video_id,
                youtube_url=excluded.youtube_url,
                created_at=excluded.created_at,
                started_at=excluded.started_at,
                finished_at=excluded.finished_at
            """,
            (
                export["id"],
                export.get("playlist_id"),
                json.dumps(export.get("run_ids") or []),
                json.dumps(export.get("style") or {}),
                export.get("title") or "",
                export.get("description") or "",
                export.get("status") or "waiting",
                float(export.get("progress") or 0),
                export.get("error"),
                export.get("video_path"),
                export.get("youtube_video_id"),
                export.get("youtube_url"),
                export.get("created_at") or _now(),
                export.get("started_at"),
                export.get("finished_at"),
            ),
        )


def _load_all() -> None:
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM youtube_exports ORDER BY created_at DESC"
        ).fetchall()
    with _lock:
        for row in rows:
            public = _row_to_public(dict(row))
            # In-flight at restart → mark failed so UI is not stuck.
            if public["status"] in {"waiting", "running"}:
                public["status"] = "failed"
                public["error"] = "Helper restarted during export"
                public["finished_at"] = _now()
                _persist(public)
            _exports[public["id"]] = public


def ensure_worker() -> None:
    global _worker_started
    with _lock:
        if _worker_started:
            return
        _worker_started = True
    _load_all()
    thread = threading.Thread(
        target=_worker_loop, name="youtube-export-worker", daemon=True
    )
    thread.start()


def list_exports(*, limit: int = 50) -> list[dict[str, Any]]:
    ensure_worker()
    cap = max(1, min(int(limit), 200))
    with _lock:
        items = sorted(
            _exports.values(),
            key=lambda e: e.get("created_at") or "",
            reverse=True,
        )
        return [dict(e) for e in items[:cap]]


def get_export(export_id: str) -> dict[str, Any] | None:
    ensure_worker()
    with _lock:
        item = _exports.get(export_id)
        return dict(item) if item else None


def enqueue_export(
    *,
    playlist_id: str | None,
    run_ids: list[str],
    style: dict[str, Any] | None,
    title: str,
    description: str = "",
) -> dict[str, Any]:
    ensure_worker()
    if not run_ids:
        raise ExportValidationError("run_ids is required")
    cleaned: list[str] = []
    for rid in run_ids:
        if not isinstance(rid, str) or not rid.strip():
            raise ExportValidationError("invalid run_id")
        cleaned.append(rid.strip())
        run = get_processing_run(rid.strip())
        if run is None or run.get("status") != "succeeded":
            raise ExportValidationError(f"run not found or not ready: {rid}")
        audio = run.get("audio_path")
        if not isinstance(audio, str) or not audio or not Path(audio).is_file():
            raise ExportValidationError(f"audio missing for run: {rid}")

    if playlist_id:
        if get_playlist(playlist_id) is None:
            raise ExportValidationError("playlist not found")

    try:
        normalized = normalize_style(style)
    except ValueError as exc:
        raise ExportValidationError(str(exc)) from exc

    trimmed_title = (title or "").strip()
    if not trimmed_title:
        raise ExportValidationError("title is required")

    if not youtube_auth.is_connected():
        raise ExportValidationError("YouTube is not connected")

    export_id = str(uuid.uuid4())
    export: dict[str, Any] = {
        "id": export_id,
        "playlist_id": playlist_id,
        "run_ids": cleaned,
        "style": normalized,
        "title": trimmed_title[:100],
        "description": description or "",
        "status": "waiting",
        "progress": 0.0,
        "error": None,
        "video_path": None,
        "youtube_video_id": None,
        "youtube_url": None,
        "created_at": _now(),
        "started_at": None,
        "finished_at": None,
    }
    with _lock:
        _exports[export_id] = export
        _cancel_flags[export_id] = threading.Event()
        _persist(export)
    return dict(export)


def cancel_export(export_id: str) -> dict[str, Any] | None:
    ensure_worker()
    with _lock:
        export = _exports.get(export_id)
        if export is None:
            return None
        flag = _cancel_flags.get(export_id)
        if flag:
            flag.set()
        if export["status"] in {"waiting"}:
            export["status"] = "cancelled"
            export["finished_at"] = _now()
            export["error"] = None
            _persist(export)
        elif export["status"] == "running":
            # Worker will flip to cancelled.
            pass
        return dict(export)


def _set_progress(export_id: str, progress: float) -> None:
    with _lock:
        export = _exports.get(export_id)
        if export is None or export.get("status") != "running":
            return
        export["progress"] = max(0.0, min(1.0, float(progress)))
        _persist(export)


def _finish(
    export_id: str,
    *,
    status: str,
    error: str | None = None,
    video_path: str | None = None,
    youtube_video_id: str | None = None,
    youtube_url: str | None = None,
    progress: float | None = None,
) -> None:
    with _lock:
        export = _exports.get(export_id)
        if export is None:
            return
        export["status"] = status
        export["error"] = error
        if video_path is not None:
            export["video_path"] = video_path
        if youtube_video_id is not None:
            export["youtube_video_id"] = youtube_video_id
        if youtube_url is not None:
            export["youtube_url"] = youtube_url
        if progress is not None:
            export["progress"] = progress
        export["finished_at"] = _now()
        _persist(export)


def _next_waiting() -> str | None:
    with _lock:
        waiting = [
            e
            for e in _exports.values()
            if e.get("status") == "waiting"
        ]
        waiting.sort(key=lambda e: e.get("created_at") or "")
        if not waiting:
            return None
        export = waiting[0]
        export["status"] = "running"
        export["started_at"] = _now()
        export["progress"] = 0.0
        _persist(export)
        return str(export["id"])


def _worker_loop() -> None:
    while True:
        export_id = _next_waiting()
        if export_id is None:
            threading.Event().wait(0.4)
            continue
        try:
            _run_export(export_id)
        except Exception as exc:
            _finish(
                export_id,
                status="failed",
                error=str(exc),
            )


def _run_export(export_id: str) -> None:
    with _lock:
        export = _exports.get(export_id)
        if export is None:
            return
        run_ids = list(export.get("run_ids") or [])
        style = dict(export.get("style") or {})
        title = str(export.get("title") or "Untitled")
        description = str(export.get("description") or "")
        cancel = _cancel_flags.setdefault(export_id, threading.Event())

    if cancel.is_set():
        _finish(export_id, status="cancelled")
        return

    chapters: list[dict[str, Any]] = []
    for rid in run_ids:
        run = get_processing_run(rid)
        if run is None:
            _finish(export_id, status="failed", error=f"run missing: {rid}")
            return
        timeline = read_timeline(rid) or {
            "granularity": "sentence",
            "parts": [],
            "marks": [],
        }
        chapters.append(
            {
                "audio_path": run["audio_path"],
                "text": run.get("text") or "",
                "timeline": timeline,
            }
        )

    work = kind_dir("exports") / export_id
    outfile = work / "output.mp4"
    try:
        def on_render_progress(value: float) -> None:
            # Render occupies 0..0.7 of overall progress.
            _set_progress(export_id, 0.7 * value)

        render_caption_video(
            chapters=chapters,
            style=style,
            work_dir=work / "work",
            outfile=outfile,
            should_cancel=cancel.is_set,
            on_progress=on_render_progress,
        )
    except VideoRenderError as exc:
        status = "cancelled" if "cancel" in exc.message.lower() else "failed"
        _finish(export_id, status=status, error=exc.message)
        _cleanup_work(work, keep_mp4=False)
        return

    if cancel.is_set():
        _finish(export_id, status="cancelled", video_path=str(outfile))
        _cleanup_work(work, keep_mp4=False)
        return

    _set_progress(export_id, 0.72)

    try:
        def on_upload_progress(value: float) -> None:
            _set_progress(export_id, 0.72 + 0.28 * value)

        result = youtube_auth.upload_video(
            file_path=outfile,
            title=title,
            description=description,
            privacy_status="unlisted",
            on_progress=on_upload_progress,
        )
    except Exception as exc:
        _finish(
            export_id,
            status="failed",
            error=f"upload failed: {exc}",
            video_path=str(outfile),
        )
        return

    _finish(
        export_id,
        status="succeeded",
        video_path=str(outfile),
        youtube_video_id=result["video_id"],
        youtube_url=result["url"],
        progress=1.0,
    )
    # Keep MP4 for debugging; drop concat workdir.
    work_dir = work / "work"
    if work_dir.is_dir():
        shutil.rmtree(work_dir, ignore_errors=True)


def _cleanup_work(work: Path, *, keep_mp4: bool) -> None:
    if keep_mp4:
        work_dir = work / "work"
        if work_dir.is_dir():
            shutil.rmtree(work_dir, ignore_errors=True)
        return
    if work.is_dir():
        shutil.rmtree(work, ignore_errors=True)
