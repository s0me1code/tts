"""SQLite index for this machine (installed models, preferences, processing runs)."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from app.paths import local_db_path


def _connect() -> sqlite3.Connection:
    path = local_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS installed_models (
                model_id TEXT PRIMARY KEY,
                installed_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS processing_runs (
                id TEXT PRIMARY KEY,
                voice_id TEXT NOT NULL,
                model_id TEXT NOT NULL,
                word_count INTEGER NOT NULL,
                duration_seconds REAL,
                compute_backend TEXT NOT NULL,
                device_name TEXT NOT NULL,
                status TEXT NOT NULL,
                started_at TEXT NOT NULL,
                finished_at TEXT,
                text TEXT,
                audio_path TEXT
            )
            """
        )
        cols = {
            row[1]
            for row in conn.execute("PRAGMA table_info(processing_runs)").fetchall()
        }
        if "text" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN text TEXT")
        if "audio_path" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN audio_path TEXT")
        if "source_id" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN source_id TEXT")
        if "saved_pick_id" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN saved_pick_id TEXT")
        if "chapter" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN chapter INTEGER")
        if "timeline_path" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN timeline_path TEXT")
        if "translation" not in cols:
            conn.execute("ALTER TABLE processing_runs ADD COLUMN translation TEXT")
        if "secondary_voice_id" not in cols:
            conn.execute(
                "ALTER TABLE processing_runs ADD COLUMN secondary_voice_id TEXT"
            )
        if "bilingual" not in cols:
            conn.execute(
                "ALTER TABLE processing_runs ADD COLUMN bilingual INTEGER NOT NULL DEFAULT 0"
            )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS playlists (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS playlist_items (
                playlist_id TEXT NOT NULL,
                run_id TEXT NOT NULL,
                position INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (playlist_id, run_id),
                FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
                FOREIGN KEY (run_id) REFERENCES processing_runs(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY,
                text TEXT NOT NULL,
                voice_id TEXT NOT NULL,
                engine_voice_id TEXT NOT NULL,
                model_id TEXT NOT NULL,
                source_id TEXT,
                saved_pick_id TEXT,
                chapter INTEGER,
                playlist_id TEXT,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                started_at TEXT,
                finished_at TEXT,
                audio_path TEXT,
                error TEXT,
                compute_backend TEXT,
                device_name TEXT,
                word_count INTEGER NOT NULL DEFAULT 0,
                duration_seconds REAL,
                processing_run_id TEXT,
                timeline_path TEXT,
                word_timestamps INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        job_cols = {
            row[1] for row in conn.execute("PRAGMA table_info(jobs)").fetchall()
        }
        if "word_timestamps" not in job_cols:
            conn.execute(
                "ALTER TABLE jobs ADD COLUMN word_timestamps INTEGER NOT NULL DEFAULT 0"
            )
        for col, ddl in (
            ("bilingual", "ALTER TABLE jobs ADD COLUMN bilingual INTEGER NOT NULL DEFAULT 0"),
            ("secondary_voice_id", "ALTER TABLE jobs ADD COLUMN secondary_voice_id TEXT"),
            (
                "secondary_engine_voice_id",
                "ALTER TABLE jobs ADD COLUMN secondary_engine_voice_id TEXT",
            ),
            ("secondary_model_id", "ALTER TABLE jobs ADD COLUMN secondary_model_id TEXT"),
            ("secondary_text", "ALTER TABLE jobs ADD COLUMN secondary_text TEXT"),
            ("translate_to", "ALTER TABLE jobs ADD COLUMN translate_to TEXT"),
            ("phase", "ALTER TABLE jobs ADD COLUMN phase TEXT"),
        ):
            if col not in job_cols:
                conn.execute(ddl)
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS youtube_exports (
                id TEXT PRIMARY KEY,
                playlist_id TEXT,
                run_ids TEXT NOT NULL,
                style_json TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL,
                progress REAL NOT NULL DEFAULT 0,
                error TEXT,
                video_path TEXT,
                youtube_video_id TEXT,
                youtube_url TEXT,
                created_at TEXT NOT NULL,
                started_at TEXT,
                finished_at TEXT
            )
            """
        )
        conn.commit()


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    init_db()
    conn = _connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
