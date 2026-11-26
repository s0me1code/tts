"""Persist ProcessingRun rows and compute voice speed."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.local_db import db


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def insert_processing_run(
    *,
    voice_id: str,
    model_id: str,
    word_count: int,
    duration_seconds: float | None,
    compute_backend: str,
    device_name: str,
    status: str,
    started_at: str | None = None,
    finished_at: str | None = None,
    run_id: str | None = None,
    text: str | None = None,
    audio_path: str | None = None,
    source_id: str | None = None,
    saved_pick_id: str | None = None,
    chapter: int | None = None,
) -> dict[str, Any]:
    rid = run_id or str(uuid.uuid4())
    started = started_at or _now()
    finished = finished_at if finished_at is not None else (
        _now() if status in {"succeeded", "failed", "cancelled"} else None
    )
    with db() as conn:
        conn.execute(
            """
            INSERT INTO processing_runs (
                id, voice_id, model_id, word_count, duration_seconds,
                compute_backend, device_name, status, started_at, finished_at,
                text, audio_path, source_id, saved_pick_id, chapter
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rid,
                voice_id,
                model_id,
                word_count,
                duration_seconds,
                compute_backend,
                device_name,
                status,
                started,
                finished,
                text,
                audio_path,
                source_id,
                saved_pick_id,
                chapter,
            ),
        )
    return get_processing_run(rid)  # type: ignore[return-value]


def get_processing_run(run_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM processing_runs WHERE id = ?",
            (run_id,),
        ).fetchone()
    if row is None:
        return None
    return dict(row)


def list_processed(*, limit: int = 20) -> list[dict[str, Any]]:
    """Succeeded runs with audio, newest finished first."""
    cap = max(1, min(int(limit), 100))
    with db() as conn:
        rows = conn.execute(
            """
            SELECT * FROM processing_runs
            WHERE status = 'succeeded'
              AND audio_path IS NOT NULL
              AND audio_path != ''
            ORDER BY COALESCE(finished_at, started_at) DESC
            LIMIT ?
            """,
            (cap,),
        ).fetchall()
    return [dict(r) for r in rows]


def voice_speed_sec_per_1k(
    voice_id: str,
    *,
    compute_backend: str | None = None,
) -> float | None:
    """Seconds per 1,000 words from succeeded runs only."""
    sql = """
        SELECT
            COALESCE(SUM(duration_seconds), 0) AS total_seconds,
            COALESCE(SUM(word_count), 0) AS total_words
        FROM processing_runs
        WHERE voice_id = ?
          AND status = 'succeeded'
          AND duration_seconds IS NOT NULL
    """
    params: list[Any] = [voice_id]
    if compute_backend is not None:
        sql += " AND compute_backend = ?"
        params.append(compute_backend)

    with db() as conn:
        row = conn.execute(sql, params).fetchone()
    if row is None:
        return None
    total_words = int(row["total_words"] or 0)
    if total_words <= 0:
        return None
    total_seconds = float(row["total_seconds"] or 0)
    return total_seconds / total_words * 1000.0
