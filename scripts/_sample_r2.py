"""Shared R2 + Postgres helpers for voice sample seed scripts."""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_dotenv() -> None:
    for path in (ROOT / ".env", ROOT / "website" / ".env.local"):
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip())


def r2_via_s3() -> bool:
    return bool(
        os.environ.get("R2_ACCOUNT_ID")
        and os.environ.get("R2_ACCESS_KEY_ID")
        and os.environ.get("R2_SECRET_ACCESS_KEY")
    )


def upload_wrangler(key: str, file_path: Path, bucket: str) -> None:
    subprocess.run(
        [
            "wrangler",
            "r2",
            "object",
            "put",
            f"{bucket}/{key}",
            "--file",
            str(file_path),
            "--remote",
            "--content-type",
            "audio/mpeg",
        ],
        check=True,
        cwd=str(ROOT),
    )


def upload_s3(key: str, file_path: Path, bucket: str) -> None:
    _require_boto3()
    import boto3

    account = os.environ["R2_ACCOUNT_ID"]
    client = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )
    client.upload_file(
        str(file_path),
        bucket,
        key,
        ExtraArgs={"ContentType": "audio/mpeg"},
    )


def _require_boto3() -> None:
    try:
        import boto3  # noqa: F401
    except ImportError as exc:
        raise SystemExit(
            "boto3 is required because R2_* env vars are set.\n"
            "Install into the helper venv, then re-run with that Python:\n"
            "  cd helper && source .venv/bin/activate && uv pip install boto3\n"
            "  cd .. && helper/.venv/bin/python scripts/seed-piper-samples.py"
        ) from exc


def object_exists(key: str, bucket: str) -> bool:
    if r2_via_s3():
        _require_boto3()
        import boto3
        from botocore.exceptions import ClientError

        account = os.environ["R2_ACCOUNT_ID"]
        client = boto3.client(
            "s3",
            endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto",
        )
        try:
            client.head_object(Bucket=bucket, Key=key)
            return True
        except ClientError:
            return False
    result = subprocess.run(
        [
            "wrangler",
            "r2",
            "object",
            "get",
            f"{bucket}/{key}",
            "--file",
            os.devnull,
            "--remote",
        ],
        cwd=str(ROOT),
        capture_output=True,
    )
    return result.returncode == 0


def upload(key: str, file_path: Path, bucket: str | None = None) -> None:
    bucket = bucket or os.environ.get("R2_BUCKET", "tts-audio")
    if r2_via_s3():
        upload_s3(key, file_path, bucket)
    else:
        upload_wrangler(key, file_path, bucket)


def update_postgres(engine_voice_id: str, key: str) -> None:
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL is required")
    import psycopg

    with psycopg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE voices
                SET processed_sample_key = %s, updated_at = NOW()
                WHERE engine_voice_id = %s
                RETURNING id
                """,
                (key, engine_voice_id),
            )
            row = cur.fetchone()
            if not row:
                raise RuntimeError(
                    f"no voice row for {engine_voice_id}; seed catalog first"
                )
        conn.commit()


def wav_to_mp3(wav: Path, mp3: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(wav),
            "-codec:a",
            "libmp3lame",
            "-q:a",
            "4",
            str(mp3),
        ],
        check=True,
        capture_output=True,
    )
