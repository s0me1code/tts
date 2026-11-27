"""In-process kitchen job queue with cooperative cancel."""

from __future__ import annotations

import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from app.engines.kokoro import (
    SynthesisCancelled,
    UnknownVoiceError,
    synthesize,
)
from app.hardware import resolve_selected, torch_device_for_backend
from app.models_registry import ModelNotInstalledError
from app.playlists import add_playlist_item, get_playlist
from app.processing_runs import insert_processing_run

_lock = threading.Lock()
_jobs: dict[str, dict[str, Any]] = {}
_cancel_flags: dict[str, threading.Event] = {}
_worker_started = False


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def word_count(text: str) -> int:
    return len([w for w in text.split() if w])


class JobValidationError(ValueError):
    pass


def list_jobs() -> list[dict[str, Any]]:
    with _lock:
        return sorted(
            (dict(j) for j in _jobs.values()),
            key=lambda j: j["created_at"],
            reverse=True,
        )


def get_job(job_id: str) -> dict[str, Any] | None:
    with _lock:
        job = _jobs.get(job_id)
        return dict(job) if job else None


def enqueue_job(
    *,
    text: str,
    voice_id: str,
    engine_voice_id: str,
    model_id: str,
    source_id: str | None = None,
    saved_pick_id: str | None = None,
    chapter: int | None = None,
    playlist_id: str | None = None,
) -> dict[str, Any]:
    if not text.strip():
        raise JobValidationError("text is required")
    if not voice_id.strip():
        raise JobValidationError("voice_id is required")
    if not engine_voice_id.strip():
        raise JobValidationError("engine_voice_id is required")
    if not model_id.strip():
        raise JobValidationError("model_id is required")
    if chapter is not None and int(chapter) < 1:
        raise JobValidationError("chapter must be >= 1")
    if playlist_id is not None and get_playlist(playlist_id) is None:
        raise JobValidationError("playlist not found")

    job_id = str(uuid.uuid4())
    job = {
        "id": job_id,
        "text": text,
        "voice_id": voice_id,
        "engine_voice_id": engine_voice_id,
        "model_id": model_id,
        "source_id": source_id,
        "saved_pick_id": saved_pick_id,
        "chapter": int(chapter) if chapter is not None else None,
        "playlist_id": playlist_id,
        "status": "waiting",
        "created_at": _now(),
        "started_at": None,
        "finished_at": None,
        "audio_path": None,
        "error": None,
        "compute_backend": None,
        "device_name": None,
        "word_count": word_count(text),
        "duration_seconds": None,
        "processing_run_id": None,
    }
    with _lock:
        _jobs[job_id] = job
        _cancel_flags[job_id] = threading.Event()
        _ensure_worker()
    return dict(job)


def stop_job(job_id: str) -> dict[str, Any]:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        flag = _cancel_flags.get(job_id)
        if flag:
            flag.set()
        if job["status"] in {"waiting"}:
            job["status"] = "cancelled"
            job["finished_at"] = _now()
            _record_run(job, status="cancelled", duration=None)
        return dict(job)


def _ensure_worker() -> None:
    global _worker_started
    if _worker_started:
        return
    _worker_started = True
    thread = threading.Thread(target=_worker_loop, name="kitchen-jobs", daemon=True)
    thread.start()


def _worker_loop() -> None:
    while True:
        job_id = _next_waiting()
        if job_id is None:
            time.sleep(0.05)
            continue
        _run_job(job_id)


def _next_waiting() -> str | None:
    with _lock:
        for job in sorted(_jobs.values(), key=lambda j: j["created_at"]):
            if job["status"] == "waiting":
                job["status"] = "running"
                job["started_at"] = _now()
                return str(job["id"])
    return None


def _run_job(job_id: str) -> None:
    with _lock:
        job = _jobs[job_id]
        text = job["text"]
        voice_id = job["voice_id"]
        engine_voice_id = job["engine_voice_id"]
        model_id = job["model_id"]
        cancel = _cancel_flags[job_id]
        words = int(job["word_count"])

    if cancel.is_set():
        _finish(job_id, status="cancelled", error=None, audio=None, duration=None)
        return

    selected = resolve_selected()
    backend = selected["compute_backend"]
    device_name = selected["device_name"]
    torch_device = torch_device_for_backend(backend)

    with _lock:
        _jobs[job_id]["compute_backend"] = backend
        _jobs[job_id]["device_name"] = device_name

    started = time.perf_counter()
    try:
        try:
            result = synthesize(
                text,
                engine_voice_id,
                device=torch_device,
                outfile_name=f"job-{job_id}.wav",
                should_cancel=cancel.is_set,
            )
        except Exception as gpu_exc:
            # Device init / GPU failure → fall back to CPU once.
            if torch_device == "cpu":
                raise gpu_exc
            backend = "cpu"
            device_name = "CPU"
            with _lock:
                _jobs[job_id]["compute_backend"] = backend
                _jobs[job_id]["device_name"] = device_name
                _jobs[job_id]["error"] = (
                    f"GPU failed ({gpu_exc}); fell back to CPU"
                )
            if cancel.is_set():
                _finish(
                    job_id,
                    status="cancelled",
                    error=None,
                    audio=None,
                    duration=None,
                    backend=backend,
                    device_name=device_name,
                )
                return
            result = synthesize(
                text,
                engine_voice_id,
                device="cpu",
                outfile_name=f"job-{job_id}.wav",
                should_cancel=cancel.is_set,
            )

        duration = time.perf_counter() - started
        path = result.path
        timeline_path = (
            str(result.timeline_path) if result.timeline_path else None
        )
        if cancel.is_set():
            _finish(
                job_id,
                status="cancelled",
                error=None,
                audio=str(path) if path else None,
                duration=duration,
                backend=backend,
                device_name=device_name,
                timeline_path=timeline_path,
            )
            return
        _finish(
            job_id,
            status="succeeded",
            error=None,
            audio=str(path),
            duration=duration,
            backend=backend,
            device_name=device_name,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
            timeline_path=timeline_path,
        )
    except ModelNotInstalledError as exc:
        duration = time.perf_counter() - started
        _finish(
            job_id,
            status="failed",
            error=str(exc),
            audio=None,
            duration=duration,
            backend=backend,
            device_name=device_name,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
        )
    except UnknownVoiceError as exc:
        duration = time.perf_counter() - started
        _finish(
            job_id,
            status="failed",
            error=str(exc),
            audio=None,
            duration=duration,
            backend=backend,
            device_name=device_name,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
        )
    except SynthesisCancelled:
        duration = time.perf_counter() - started
        _finish(
            job_id,
            status="cancelled",
            error=None,
            audio=None,
            duration=duration,
            backend=backend,
            device_name=device_name,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
        )
    except Exception as exc:  # noqa: BLE001 — surface to job status
        duration = time.perf_counter() - started
        _finish(
            job_id,
            status="failed",
            error=str(exc),
            audio=None,
            duration=duration,
            backend=backend,
            device_name=device_name,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
        )


def _finish(
    job_id: str,
    *,
    status: str,
    error: str | None,
    audio: str | None,
    duration: float | None,
    backend: str | None = None,
    device_name: str | None = None,
    words: int | None = None,
    voice_id: str | None = None,
    model_id: str | None = None,
    timeline_path: str | None = None,
) -> None:
    with _lock:
        job = _jobs[job_id]
        job["status"] = status
        job["finished_at"] = _now()
        if error and not job.get("error"):
            job["error"] = error
        elif error:
            job["error"] = error
        job["audio_path"] = audio
        job["timeline_path"] = timeline_path
        job["duration_seconds"] = duration
        if backend:
            job["compute_backend"] = backend
        if device_name:
            job["device_name"] = device_name
        _record_run(
            job,
            status=status,
            duration=duration,
            words=words,
            voice_id=voice_id,
            model_id=model_id,
            timeline_path=timeline_path,
        )


def _record_run(
    job: dict[str, Any],
    *,
    status: str,
    duration: float | None,
    words: int | None = None,
    voice_id: str | None = None,
    model_id: str | None = None,
    timeline_path: str | None = None,
) -> None:
    if job.get("processing_run_id"):
        return
    run = insert_processing_run(
        voice_id=voice_id or str(job["voice_id"]),
        model_id=model_id or str(job["model_id"]),
        word_count=int(words if words is not None else job["word_count"]),
        duration_seconds=duration,
        compute_backend=str(job.get("compute_backend") or "cpu"),
        device_name=str(job.get("device_name") or "CPU"),
        status=status,
        started_at=job.get("started_at") or job.get("created_at"),
        finished_at=job.get("finished_at") or _now(),
        text=str(job.get("text") or "") or None,
        audio_path=str(job["audio_path"]) if job.get("audio_path") else None,
        timeline_path=timeline_path
        or (str(job["timeline_path"]) if job.get("timeline_path") else None),
        source_id=str(job["source_id"]) if job.get("source_id") else None,
        saved_pick_id=str(job["saved_pick_id"]) if job.get("saved_pick_id") else None,
        chapter=int(job["chapter"]) if job.get("chapter") is not None else None,
    )
    job["processing_run_id"] = run["id"]
    playlist_id = job.get("playlist_id")
    if status == "succeeded" and playlist_id:
        try:
            add_playlist_item(str(playlist_id), run["id"])
        except Exception:
            # Job audio already succeeded; playlist attach is best-effort.
            pass


def reset_jobs_for_tests() -> None:
    """Clear in-memory jobs (unit tests only)."""
    global _worker_started
    with _lock:
        _jobs.clear()
        _cancel_flags.clear()
        # Keep worker thread; it idles when empty.


def put_job_for_tests(job: dict[str, Any]) -> dict[str, Any]:
    """Insert a job record for unit tests (no enqueue/worker)."""
    job_id = str(job["id"])
    with _lock:
        _jobs[job_id] = dict(job)
        _cancel_flags.setdefault(job_id, threading.Event())
    return dict(_jobs[job_id])
