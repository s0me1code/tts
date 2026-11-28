"""In-process kitchen job queue with cooperative cancel and pause."""

from __future__ import annotations

import json
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import soundfile as sf

from app.bilingual import align_secondary_parts, synthesize_bilingual
from app.engines.common import (
    AlignerNotInstalledError,
    SynthesisCancelled,
    UnknownVoiceError,
)
from app.engines import kokoro as kokoro_engine
from app.engines import qwen3 as qwen3_engine
from app.hardware import resolve_selected, torch_device_for_backend
from app.local_db import db
from app.models_registry import (
    KOKORO_MODEL_ID,
    QWEN_ALIGNER_MODEL_ID,
    QWEN_TTS_MODEL_ID,
    ModelNotInstalledError,
    is_installed,
)
from app.paths import kind_dir
from app.playlists import add_playlist_item, get_playlist
from app.processing_runs import insert_processing_run
from app.translate import TranslationError, split_paragraphs, translate_paragraphs

_lock = threading.Lock()
_jobs: dict[str, dict[str, Any]] = {}
_cancel_flags: dict[str, threading.Event] = {}
_worker_started = False
_paused = False
_loaded_from_db = False


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def word_count(text: str) -> int:
    return len([w for w in text.split() if w])


class JobValidationError(ValueError):
    pass


def is_paused() -> bool:
    with _lock:
        return _paused


def pause_queue() -> bool:
    global _paused
    with _lock:
        _paused = True
        return _paused


def resume_queue() -> bool:
    global _paused
    with _lock:
        _paused = False
        return _paused


def _job_row(job: dict[str, Any]) -> tuple[Any, ...]:
    return (
        job["id"],
        job.get("text") or "",
        job.get("voice_id") or "",
        job.get("engine_voice_id") or "",
        job.get("model_id") or "",
        job.get("source_id"),
        job.get("saved_pick_id"),
        job.get("chapter"),
        job.get("playlist_id"),
        job.get("status") or "waiting",
        job.get("created_at") or _now(),
        job.get("started_at"),
        job.get("finished_at"),
        job.get("audio_path"),
        job.get("error"),
        job.get("compute_backend"),
        job.get("device_name"),
        int(job.get("word_count") or 0),
        job.get("duration_seconds"),
        job.get("processing_run_id"),
        job.get("timeline_path"),
        1 if job.get("word_timestamps") else 0,
        1 if job.get("bilingual") else 0,
        job.get("secondary_voice_id"),
        job.get("secondary_engine_voice_id"),
        job.get("secondary_model_id"),
        job.get("secondary_text"),
        job.get("translate_to"),
        job.get("phase"),
    )


def _persist_job(job: dict[str, Any]) -> None:
    with db() as conn:
        conn.execute(
            """
            INSERT INTO jobs (
                id, text, voice_id, engine_voice_id, model_id,
                source_id, saved_pick_id, chapter, playlist_id,
                status, created_at, started_at, finished_at,
                audio_path, error, compute_backend, device_name,
                word_count, duration_seconds, processing_run_id, timeline_path,
                word_timestamps, bilingual, secondary_voice_id,
                secondary_engine_voice_id, secondary_model_id, secondary_text,
                translate_to, phase
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                text=excluded.text,
                voice_id=excluded.voice_id,
                engine_voice_id=excluded.engine_voice_id,
                model_id=excluded.model_id,
                source_id=excluded.source_id,
                saved_pick_id=excluded.saved_pick_id,
                chapter=excluded.chapter,
                playlist_id=excluded.playlist_id,
                status=excluded.status,
                created_at=excluded.created_at,
                started_at=excluded.started_at,
                finished_at=excluded.finished_at,
                audio_path=excluded.audio_path,
                error=excluded.error,
                compute_backend=excluded.compute_backend,
                device_name=excluded.device_name,
                word_count=excluded.word_count,
                duration_seconds=excluded.duration_seconds,
                processing_run_id=excluded.processing_run_id,
                timeline_path=excluded.timeline_path,
                word_timestamps=excluded.word_timestamps,
                bilingual=excluded.bilingual,
                secondary_voice_id=excluded.secondary_voice_id,
                secondary_engine_voice_id=excluded.secondary_engine_voice_id,
                secondary_model_id=excluded.secondary_model_id,
                secondary_text=excluded.secondary_text,
                translate_to=excluded.translate_to,
                phase=excluded.phase
            """,
            _job_row(job),
        )


def _delete_job_row(job_id: str) -> None:
    with db() as conn:
        conn.execute("DELETE FROM jobs WHERE id = ?", (job_id,))


def _row_to_job(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "text": row["text"],
        "voice_id": row["voice_id"],
        "engine_voice_id": row["engine_voice_id"],
        "model_id": row["model_id"],
        "source_id": row["source_id"],
        "saved_pick_id": row["saved_pick_id"],
        "chapter": row["chapter"],
        "playlist_id": row["playlist_id"],
        "status": row["status"],
        "created_at": row["created_at"],
        "started_at": row["started_at"],
        "finished_at": row["finished_at"],
        "audio_path": row["audio_path"],
        "error": row["error"],
        "compute_backend": row["compute_backend"],
        "device_name": row["device_name"],
        "word_count": int(row["word_count"] or 0),
        "duration_seconds": row["duration_seconds"],
        "processing_run_id": row["processing_run_id"],
        "timeline_path": row["timeline_path"],
        "word_timestamps": bool(row["word_timestamps"])
        if "word_timestamps" in row.keys()
        else False,
        "bilingual": bool(row["bilingual"])
        if "bilingual" in row.keys()
        else False,
        "secondary_voice_id": row["secondary_voice_id"]
        if "secondary_voice_id" in row.keys()
        else None,
        "secondary_engine_voice_id": row["secondary_engine_voice_id"]
        if "secondary_engine_voice_id" in row.keys()
        else None,
        "secondary_model_id": row["secondary_model_id"]
        if "secondary_model_id" in row.keys()
        else None,
        "secondary_text": row["secondary_text"]
        if "secondary_text" in row.keys()
        else None,
        "translate_to": row["translate_to"]
        if "translate_to" in row.keys()
        else None,
        "phase": row["phase"] if "phase" in row.keys() else None,
        "progress": 0.0,
    }


def load_jobs_from_db() -> None:
    """Restore jobs from SQLite. In-flight running → waiting (re-queue)."""
    global _loaded_from_db
    with _lock:
        if _loaded_from_db and _jobs:
            return
        with db() as conn:
            rows = conn.execute(
                """
                SELECT * FROM jobs
                WHERE status IN ('waiting', 'running', 'failed', 'cancelled')
                ORDER BY created_at ASC
                """
            ).fetchall()
        for row in rows:
            job = _row_to_job(row)
            if job["status"] == "running":
                job["status"] = "waiting"
                job["started_at"] = None
                job["phase"] = "queued"
                job["progress"] = 0.0
                _persist_job(job)
            job_id = str(job["id"])
            _jobs[job_id] = job
            _cancel_flags.setdefault(job_id, threading.Event())
        _loaded_from_db = True
        if any(j["status"] == "waiting" for j in _jobs.values()):
            _ensure_worker()


def list_jobs() -> list[dict[str, Any]]:
    load_jobs_from_db()
    with _lock:
        return sorted(
            (dict(j) for j in _jobs.values()),
            key=lambda j: j["created_at"],
            reverse=True,
        )


def get_job(job_id: str) -> dict[str, Any] | None:
    load_jobs_from_db()
    with _lock:
        job = _jobs.get(job_id)
        return dict(job) if job else None


def synthesize_for_model(
    *,
    model_id: str,
    text: str,
    engine_voice_id: str,
    device: str,
    outfile_name: str | None,
    should_cancel: Any,
    on_progress: Any,
    word_timestamps: bool,
) -> Any:
    if model_id == KOKORO_MODEL_ID:
        return kokoro_engine.synthesize(
            text,
            engine_voice_id,
            device=device,
            outfile_name=outfile_name,
            should_cancel=should_cancel,
            on_progress=on_progress,
        )
    if model_id == QWEN_TTS_MODEL_ID:
        return qwen3_engine.synthesize(
            text,
            engine_voice_id,
            device=device,
            outfile_name=outfile_name,
            should_cancel=should_cancel,
            on_progress=on_progress,
            word_timestamps=word_timestamps,
        )
    raise JobValidationError(f"unknown model: {model_id}")


def _validate_word_timestamps(model_id: str, want_words: bool) -> bool:
    if not want_words:
        return False
    if model_id == QWEN_TTS_MODEL_ID:
        if not is_installed(QWEN_ALIGNER_MODEL_ID):
            raise JobValidationError(
                f"word timeline requires install of {QWEN_ALIGNER_MODEL_ID}"
            )
        return True
    if model_id == KOKORO_MODEL_ID:
        # Kokoro English already emits word marks; flag is a no-op.
        return False
    return want_words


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
    word_timestamps: bool = False,
    bilingual: bool = False,
    secondary_voice_id: str | None = None,
    secondary_engine_voice_id: str | None = None,
    secondary_model_id: str | None = None,
    secondary_text: str | None = None,
    translate_to: str | None = None,
) -> dict[str, Any]:
    load_jobs_from_db()
    if not text.strip():
        raise JobValidationError("text is required")
    if not voice_id.strip():
        raise JobValidationError("voice_id is required")
    if not engine_voice_id.strip():
        raise JobValidationError("engine_voice_id is required")
    if not model_id.strip():
        raise JobValidationError("model_id is required")
    if model_id not in {KOKORO_MODEL_ID, QWEN_TTS_MODEL_ID}:
        raise JobValidationError(f"unknown model: {model_id}")
    if chapter is not None and int(chapter) < 1:
        raise JobValidationError("chapter must be >= 1")
    if playlist_id is not None and get_playlist(playlist_id) is None:
        raise JobValidationError("playlist not found")
    want_words = _validate_word_timestamps(model_id, bool(word_timestamps))
    is_bilingual = bool(bilingual)
    if is_bilingual:
        if not (secondary_voice_id or "").strip():
            raise JobValidationError("secondary_voice_id is required for bilingual")
        if not (secondary_engine_voice_id or "").strip():
            raise JobValidationError(
                "secondary_engine_voice_id is required for bilingual"
            )
        if not (secondary_model_id or "").strip():
            raise JobValidationError("secondary_model_id is required for bilingual")
        if secondary_model_id not in {KOKORO_MODEL_ID, QWEN_TTS_MODEL_ID}:
            raise JobValidationError(f"unknown secondary model: {secondary_model_id}")
        has_secondary = bool((secondary_text or "").strip())
        has_translate = bool((translate_to or "").strip())
        if has_secondary == has_translate:
            raise JobValidationError(
                "bilingual requires exactly one of secondary_text or translate_to"
            )
        _validate_word_timestamps(secondary_model_id, bool(word_timestamps))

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
        "timeline_path": None,
        "word_timestamps": want_words,
        "bilingual": is_bilingual,
        "secondary_voice_id": secondary_voice_id if is_bilingual else None,
        "secondary_engine_voice_id": (
            secondary_engine_voice_id if is_bilingual else None
        ),
        "secondary_model_id": secondary_model_id if is_bilingual else None,
        "secondary_text": secondary_text if is_bilingual else None,
        "translate_to": translate_to if is_bilingual else None,
        "translation": None,
        "phase": "queued",
        "progress": 0.0,
    }
    with _lock:
        _jobs[job_id] = job
        _cancel_flags[job_id] = threading.Event()
        _persist_job(job)
        _ensure_worker()
    return dict(job)


def stop_job(job_id: str) -> dict[str, Any]:
    load_jobs_from_db()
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
            _persist_job(job)
        return dict(job)


def remove_job(job_id: str) -> dict[str, Any]:
    """Drop a job from the queue (cancel first if still active)."""
    load_jobs_from_db()
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        snapshot = dict(job)
        flag = _cancel_flags.get(job_id)
        if flag:
            flag.set()
        _jobs.pop(job_id, None)
        _cancel_flags.pop(job_id, None)
        _delete_job_row(job_id)
        snapshot["status"] = "removed"
        snapshot["finished_at"] = snapshot.get("finished_at") or _now()
        return snapshot


def retry_job(job_id: str) -> dict[str, Any]:
    """Re-queue a failed or cancelled job."""
    load_jobs_from_db()
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        if job["status"] not in {"failed", "cancelled"}:
            raise JobValidationError(
                f"only failed or cancelled jobs can be retried (got {job['status']})"
            )
        job["status"] = "waiting"
        job["error"] = None
        job["started_at"] = None
        job["finished_at"] = None
        job["audio_path"] = None
        job["timeline_path"] = None
        job["duration_seconds"] = None
        job["processing_run_id"] = None
        job["phase"] = "queued"
        job["progress"] = 0.0
        job["compute_backend"] = None
        job["device_name"] = None
        _cancel_flags[job_id] = threading.Event()
        _persist_job(job)
        _ensure_worker()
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
        if _paused:
            return None
        for job in sorted(_jobs.values(), key=lambda j: j["created_at"]):
            if job["status"] == "waiting":
                job["status"] = "running"
                job["started_at"] = _now()
                _persist_job(job)
                return str(job["id"])
    return None


def _set_progress(job_id: str, progress: float) -> None:
    with _lock:
        job = _jobs.get(job_id)
        if job is None or job.get("status") != "running":
            return
        job["progress"] = max(0.0, min(1.0, float(progress)))


def _set_phase(job_id: str, phase: str) -> None:
    """Set job phase and reset progress to 0 for the new phase."""
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return
        job["phase"] = phase
        job["progress"] = 0.0
        _persist_job(job)


def _paragraph_synth(
    *,
    model_id: str,
    engine_voice_id: str,
    device: str,
    word_timestamps: bool,
    should_cancel: Any,
    job_id: str,
):
    counter = {"n": 0}

    def synthesize(text: str) -> tuple[Any, int, dict[str, Any], bool]:
        if should_cancel():
            raise SynthesisCancelled()
        counter["n"] += 1
        result = synthesize_for_model(
            model_id=model_id,
            text=text,
            engine_voice_id=engine_voice_id,
            device=device,
            outfile_name=f"job-{job_id}-p{counter['n']}.wav",
            should_cancel=should_cancel,
            on_progress=None,
            word_timestamps=word_timestamps,
        )
        audio, rate = sf.read(str(result.path), dtype="float32")
        if hasattr(audio, "ndim") and audio.ndim > 1:
            audio = audio.mean(axis=1)
        estimated = (result.timeline or {}).get("granularity") != "word"
        return audio, int(rate), result.timeline or {}, estimated

    return synthesize


def _run_bilingual_job(
    job_id: str,
    *,
    text: str,
    model_id: str,
    engine_voice_id: str,
    secondary_model_id: str,
    secondary_engine_voice_id: str,
    secondary_text: str | None,
    translate_to: str | None,
    word_timestamps: bool,
    device: str,
    cancel: Any,
    on_progress: Any,
) -> tuple[Path, str, list[str], str]:
    primary_parts = split_paragraphs(text)
    if secondary_text and secondary_text.strip():
        secondary_parts = align_secondary_parts(primary_parts, secondary_text)
    else:
        spoken = [primary_parts[i] for i in range(len(primary_parts)) if primary_parts[i].strip()]
        _set_phase(job_id, "translating")
        translated = translate_paragraphs(
            spoken,
            str(translate_to),
            on_progress=on_progress,
        )
        secondary_parts = [""] * len(primary_parts)
        spoken_indexes = [i for i, part in enumerate(primary_parts) if part.strip()]
        for index, part_text in zip(spoken_indexes, translated, strict=True):
            secondary_parts[index] = part_text

    _set_phase(job_id, "synthesizing")
    primary_synth = _paragraph_synth(
        model_id=model_id,
        engine_voice_id=engine_voice_id,
        device=device,
        word_timestamps=word_timestamps and model_id == QWEN_TTS_MODEL_ID,
        should_cancel=cancel.is_set,
        job_id=job_id,
    )
    secondary_synth = _paragraph_synth(
        model_id=secondary_model_id,
        engine_voice_id=secondary_engine_voice_id,
        device=device,
        word_timestamps=word_timestamps and secondary_model_id == QWEN_TTS_MODEL_ID,
        should_cancel=cancel.is_set,
        job_id=f"{job_id}-sec",
    )
    result = synthesize_bilingual(
        primary_parts,
        secondary_parts,
        primary_synth,
        secondary_synth,
        on_progress=on_progress,
    )
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    out_path = audio_dir / f"job-{job_id}.wav"
    out_path.write_bytes(result.wav)
    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(result.timeline), encoding="utf-8")
    return out_path, str(timeline_path), result.translation, result.primary_text


def _run_job(job_id: str) -> None:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return
        text = job["text"]
        voice_id = job["voice_id"]
        engine_voice_id = job["engine_voice_id"]
        model_id = job["model_id"]
        word_timestamps = bool(job.get("word_timestamps"))
        bilingual = bool(job.get("bilingual"))
        secondary_voice_id = job.get("secondary_voice_id")
        secondary_engine_voice_id = job.get("secondary_engine_voice_id")
        secondary_model_id = job.get("secondary_model_id")
        secondary_text = job.get("secondary_text")
        translate_to = job.get("translate_to")
        cancel = _cancel_flags.setdefault(job_id, threading.Event())
        words = int(job["word_count"])
        job["progress"] = 0.0
        if not bilingual:
            job["phase"] = "synthesizing"
            _persist_job(job)

    if cancel.is_set():
        _finish(job_id, status="cancelled", error=None, audio=None, duration=None)
        return

    selected = resolve_selected()
    backend = selected["compute_backend"]
    device_name = selected["device_name"]
    torch_device = torch_device_for_backend(backend)

    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return
        job["compute_backend"] = backend
        job["device_name"] = device_name
        _persist_job(job)

    def on_progress(value: float) -> None:
        _set_progress(job_id, value)

    started = time.perf_counter()
    try:
        translation: list[str] | None = None
        try:
            if bilingual:
                path, timeline_path, translation, primary_text = _run_bilingual_job(
                    job_id,
                    text=text,
                    model_id=model_id,
                    engine_voice_id=engine_voice_id,
                    secondary_model_id=str(secondary_model_id),
                    secondary_engine_voice_id=str(secondary_engine_voice_id),
                    secondary_text=secondary_text,
                    translate_to=translate_to,
                    word_timestamps=word_timestamps,
                    device=torch_device,
                    cancel=cancel,
                    on_progress=on_progress,
                )
                with _lock:
                    job = _jobs.get(job_id)
                    if job is not None:
                        job["text"] = primary_text
                        job["translation"] = translation
            else:
                result = synthesize_for_model(
                    model_id=model_id,
                    text=text,
                    engine_voice_id=engine_voice_id,
                    device=torch_device,
                    outfile_name=f"job-{job_id}.wav",
                    should_cancel=cancel.is_set,
                    on_progress=on_progress,
                    word_timestamps=word_timestamps,
                )
                path = result.path
                timeline_path = (
                    str(result.timeline_path) if result.timeline_path else None
                )
        except Exception as gpu_exc:
            # Device init / GPU failure → fall back to CPU once.
            if torch_device == "cpu":
                raise gpu_exc
            if isinstance(
                gpu_exc,
                (
                    ModelNotInstalledError,
                    UnknownVoiceError,
                    AlignerNotInstalledError,
                    SynthesisCancelled,
                    JobValidationError,
                    TranslationError,
                ),
            ):
                raise gpu_exc
            backend = "cpu"
            device_name = "CPU"
            with _lock:
                job = _jobs.get(job_id)
                if job is None:
                    return
                job["compute_backend"] = backend
                job["device_name"] = device_name
                job["error"] = f"GPU failed ({gpu_exc}); fell back to CPU"
                _persist_job(job)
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
            if bilingual:
                path, timeline_path, translation, primary_text = _run_bilingual_job(
                    job_id,
                    text=text,
                    model_id=model_id,
                    engine_voice_id=engine_voice_id,
                    secondary_model_id=str(secondary_model_id),
                    secondary_engine_voice_id=str(secondary_engine_voice_id),
                    secondary_text=secondary_text,
                    translate_to=translate_to,
                    word_timestamps=word_timestamps,
                    device="cpu",
                    cancel=cancel,
                    on_progress=on_progress,
                )
                with _lock:
                    job = _jobs.get(job_id)
                    if job is not None:
                        job["text"] = primary_text
                        job["translation"] = translation
            else:
                result = synthesize_for_model(
                    model_id=model_id,
                    text=text,
                    engine_voice_id=engine_voice_id,
                    device="cpu",
                    outfile_name=f"job-{job_id}.wav",
                    should_cancel=cancel.is_set,
                    on_progress=on_progress,
                    word_timestamps=word_timestamps,
                )
                path = result.path
                timeline_path = (
                    str(result.timeline_path) if result.timeline_path else None
                )

        duration = time.perf_counter() - started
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
            translation=translation,
            secondary_voice_id=str(secondary_voice_id) if bilingual else None,
            bilingual=bilingual,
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
    except AlignerNotInstalledError as exc:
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
    except TranslationError as exc:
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
    translation: list[str] | None = None,
    secondary_voice_id: str | None = None,
    bilingual: bool = False,
) -> None:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return
        job["status"] = status
        job["finished_at"] = _now()
        job["progress"] = 1.0 if status == "succeeded" else float(job.get("progress") or 0.0)
        if error and not job.get("error"):
            job["error"] = error
        elif error:
            job["error"] = error
        job["audio_path"] = audio
        job["timeline_path"] = timeline_path
        job["duration_seconds"] = duration
        if translation is not None:
            job["translation"] = translation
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
            translation=translation if translation is not None else job.get("translation"),
            secondary_voice_id=secondary_voice_id
            or job.get("secondary_voice_id"),
            bilingual=bilingual or bool(job.get("bilingual")),
        )
        if status == "succeeded":
            _delete_job_row(job_id)
            # Keep in memory briefly for Kitchen polling, but drop from DB.
        else:
            _persist_job(job)


def _record_run(
    job: dict[str, Any],
    *,
    status: str,
    duration: float | None,
    words: int | None = None,
    voice_id: str | None = None,
    model_id: str | None = None,
    timeline_path: str | None = None,
    translation: list[str] | None = None,
    secondary_voice_id: str | None = None,
    bilingual: bool = False,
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
        translation=translation,
        secondary_voice_id=str(secondary_voice_id)
        if secondary_voice_id
        else None,
        bilingual=bilingual,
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
    """Clear in-memory jobs and DB job rows (unit tests only)."""
    global _worker_started, _paused, _loaded_from_db
    with _lock:
        _jobs.clear()
        _cancel_flags.clear()
        _paused = False
        _loaded_from_db = True  # skip auto-load until we clear DB
        try:
            with db() as conn:
                conn.execute("DELETE FROM jobs")
        except Exception:
            pass
        _loaded_from_db = True


def put_job_for_tests(job: dict[str, Any]) -> dict[str, Any]:
    """Insert a job record for unit tests (no enqueue/worker)."""
    job_id = str(job["id"])
    with _lock:
        stored = dict(job)
        stored.setdefault("timeline_path", None)
        stored.setdefault("playlist_id", None)
        stored.setdefault("source_id", None)
        stored.setdefault("saved_pick_id", None)
        stored.setdefault("chapter", None)
        stored.setdefault("word_timestamps", False)
        stored.setdefault("bilingual", False)
        stored.setdefault("secondary_voice_id", None)
        stored.setdefault("secondary_engine_voice_id", None)
        stored.setdefault("secondary_model_id", None)
        stored.setdefault("secondary_text", None)
        stored.setdefault("translate_to", None)
        stored.setdefault("translation", None)
        stored.setdefault("phase", None)
        stored.setdefault("progress", 0.0)
        _jobs[job_id] = stored
        _cancel_flags.setdefault(job_id, threading.Event())
        _persist_job(stored)
    return dict(_jobs[job_id])


def clear_memory_keep_db_for_tests() -> None:
    """Simulate helper restart: wipe memory, keep SQLite rows."""
    global _loaded_from_db
    with _lock:
        _jobs.clear()
        _cancel_flags.clear()
        _loaded_from_db = False
