"""Local playlists of processed runs (helper SQLite)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.local_db import db
from app.processing_runs import get_processing_run


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def list_playlists() -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            """
            SELECT
                p.*,
                COUNT(i.run_id) AS track_count,
                COALESCE(SUM(r.duration_seconds), 0) AS total_duration_seconds
            FROM playlists p
            LEFT JOIN playlist_items i ON i.playlist_id = p.id
            LEFT JOIN processing_runs r
                ON r.id = i.run_id
               AND r.status = 'succeeded'
            GROUP BY p.id
            ORDER BY p.updated_at DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


def get_playlist(playlist_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM playlists WHERE id = ?",
            (playlist_id,),
        ).fetchone()
    if row is None:
        return None
    return dict(row)


def create_playlist(*, name: str) -> dict[str, Any]:
    trimmed = name.strip()
    if not trimmed:
        raise ValueError("name is required")
    pid = str(uuid.uuid4())
    now = _now()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO playlists (id, name, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (pid, trimmed, now, now),
        )
    playlist = get_playlist(pid)
    assert playlist is not None
    playlist["track_count"] = 0
    playlist["total_duration_seconds"] = 0
    return playlist


def update_playlist(playlist_id: str, *, name: str) -> dict[str, Any] | None:
    trimmed = name.strip()
    if not trimmed:
        raise ValueError("name is required")
    if get_playlist(playlist_id) is None:
        return None
    with db() as conn:
        conn.execute(
            """
            UPDATE playlists
            SET name = ?, updated_at = ?
            WHERE id = ?
            """,
            (trimmed, _now(), playlist_id),
        )
    return get_playlist(playlist_id)


def delete_playlist(playlist_id: str) -> bool:
    if get_playlist(playlist_id) is None:
        return False
    with db() as conn:
        conn.execute("DELETE FROM playlist_items WHERE playlist_id = ?", (playlist_id,))
        conn.execute("DELETE FROM playlists WHERE id = ?", (playlist_id,))
    return True


def list_playlist_items(playlist_id: str) -> list[dict[str, Any]] | None:
    if get_playlist(playlist_id) is None:
        return None
    with db() as conn:
        rows = conn.execute(
            """
            SELECT
                i.playlist_id,
                i.run_id,
                i.position,
                r.text,
                r.voice_id,
                r.model_id,
                r.duration_seconds,
                r.word_count,
                r.source_id,
                r.chapter,
                r.finished_at,
                r.audio_path
            FROM playlist_items i
            JOIN processing_runs r ON r.id = i.run_id
            WHERE i.playlist_id = ?
              AND r.status = 'succeeded'
              AND r.audio_path IS NOT NULL
              AND r.audio_path != ''
            ORDER BY i.position ASC, i.run_id ASC
            """,
            (playlist_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def add_playlist_item(playlist_id: str, run_id: str) -> dict[str, Any] | None:
    if get_playlist(playlist_id) is None:
        return None
    run = get_processing_run(run_id)
    if run is None or run.get("status") != "succeeded":
        raise ValueError("processed run not found")
    with db() as conn:
        existing = conn.execute(
            """
            SELECT 1 FROM playlist_items
            WHERE playlist_id = ? AND run_id = ?
            """,
            (playlist_id, run_id),
        ).fetchone()
        if existing is not None:
            return {"playlist_id": playlist_id, "run_id": run_id, "already": True}
        row = conn.execute(
            """
            SELECT COALESCE(MAX(position), -1) AS max_pos
            FROM playlist_items
            WHERE playlist_id = ?
            """,
            (playlist_id,),
        ).fetchone()
        next_pos = int(row["max_pos"] if row else -1) + 1
        conn.execute(
            """
            INSERT INTO playlist_items (playlist_id, run_id, position)
            VALUES (?, ?, ?)
            """,
            (playlist_id, run_id, next_pos),
        )
        conn.execute(
            "UPDATE playlists SET updated_at = ? WHERE id = ?",
            (_now(), playlist_id),
        )
    return {"playlist_id": playlist_id, "run_id": run_id, "position": next_pos}


def remove_playlist_item(playlist_id: str, run_id: str) -> bool:
    if get_playlist(playlist_id) is None:
        return False
    with db() as conn:
        cur = conn.execute(
            """
            DELETE FROM playlist_items
            WHERE playlist_id = ? AND run_id = ?
            """,
            (playlist_id, run_id),
        )
        if cur.rowcount == 0:
            return False
        conn.execute(
            "UPDATE playlists SET updated_at = ? WHERE id = ?",
            (_now(), playlist_id),
        )
    return True


def reorder_playlist_items(
    playlist_id: str, run_ids: list[str]
) -> list[dict[str, Any]] | None:
    if get_playlist(playlist_id) is None:
        return None
    with db() as conn:
        existing = {
            row["run_id"]
            for row in conn.execute(
                "SELECT run_id FROM playlist_items WHERE playlist_id = ?",
                (playlist_id,),
            ).fetchall()
        }
        if set(run_ids) != existing:
            raise ValueError("run_ids must match current playlist membership")
        for index, run_id in enumerate(run_ids):
            conn.execute(
                """
                UPDATE playlist_items
                SET position = ?
                WHERE playlist_id = ? AND run_id = ?
                """,
                (index, playlist_id, run_id),
            )
        conn.execute(
            "UPDATE playlists SET updated_at = ? WHERE id = ?",
            (_now(), playlist_id),
        )
    return list_playlist_items(playlist_id)
