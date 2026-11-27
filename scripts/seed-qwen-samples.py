#!/usr/bin/env python3
"""Synthesize German Qwen3 processed samples, upload to R2, set Postgres keys.

GPU-gated: aborts unless helper resolve_selected is a non-CPU backend and a
short smoke synth runs on that GPU device.

Requires:
  - qwen3-tts-0.6b installed in the helper data dir
  - ffmpeg on PATH
  - DATABASE_URL
  - Either wrangler (logged in) or R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY

Usage (from repo root):
  cd helper && source .venv/bin/activate
  cd .. && python scripts/seed-qwen-samples.py
  python scripts/seed-qwen-samples.py --force
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "helper"

QWEN_TTS_MODEL_ID = "qwen3-tts-0.6b"

GERMAN_PHRASE = (
    "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
    "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
    "Dinge, von denen er sich nicht trennen wollte."
)

# German catalog slice only (this pass).
ENGINE_VOICE_IDS = [
    "de_Vivian",
    "de_Serena",
    "de_Uncle_Fu",
    "de_Dylan",
    "de_Eric",
    "de_Ryan",
    "de_Aiden",
    "de_Ono_Anna",
    "de_Sohee",
]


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


def sample_key(engine_voice_id: str) -> str:
    return f"voices/{QWEN_TTS_MODEL_ID}/{engine_voice_id}/processed.mp3"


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
    try:
        import boto3
    except ImportError as exc:
        raise SystemExit(
            "boto3 required for S3 R2 upload (pip install boto3), "
            "or use wrangler without R2_* keys"
        ) from exc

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


def object_exists_wrangler(key: str, bucket: str) -> bool:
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


def object_exists_s3(key: str, bucket: str) -> bool:
    try:
        import boto3
        from botocore.exceptions import ClientError
    except ImportError:
        return False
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


def update_postgres(engine_voice_id: str, key: str) -> None:
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL is required")
    try:
        import psycopg
    except ImportError as exc:
        raise SystemExit(
            "psycopg required (pip install 'psycopg[binary]') to update Postgres"
        ) from exc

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
                    f"no voice row for {engine_voice_id}; seed Qwen catalog first"
                )
        conn.commit()


def require_gpu_smoke() -> str:
    """Fail unless Qwen can synth on a non-CPU helper backend. Returns torch device."""
    from app.engines.qwen3 import synthesize
    from app.hardware import resolve_selected, torch_device_for_backend

    selected = resolve_selected()
    backend = selected["compute_backend"]
    device_name = selected["device_name"]
    if backend == "cpu":
        raise SystemExit(
            "Qwen sample seed requires GPU (cuda/rocm/mps); "
            f"helper resolved {backend}/{device_name}. "
            "Disable force-cpu and fix Torch GPU install before seeding."
        )
    torch_device = torch_device_for_backend(backend)
    if torch_device == "cpu":
        raise SystemExit(
            f"backend {backend} mapped to cpu device; refusing to seed on CPU"
        )

    print(f"GPU smoke on {backend} ({device_name}) device={torch_device}")
    result = synthesize(
        "Guten Tag.",
        "de_Aiden",
        device=torch_device,
        outfile_name="qwen-gpu-smoke.wav",
        word_timestamps=False,
    )
    if not result.path.is_file() or result.path.stat().st_size < 500:
        raise SystemExit("GPU smoke synth failed to write usable audio")
    print("GPU smoke ok")
    return torch_device


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-synthesize and re-upload even when the object/key already exist",
    )
    parser.add_argument(
        "--only",
        action="append",
        dest="only",
        help="Limit to one or more German engine_voice_id values (repeatable)",
    )
    args = parser.parse_args()
    load_dotenv()

    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")

    sys.path.insert(0, str(HELPER))
    from app.engines.qwen3 import synthesize  # noqa: E402
    from app.models_registry import is_installed  # noqa: E402

    if not is_installed(QWEN_TTS_MODEL_ID):
        raise SystemExit(
            f"{QWEN_TTS_MODEL_ID} is not installed; install via the helper first"
        )

    torch_device = require_gpu_smoke()

    bucket = os.environ.get("R2_BUCKET", "tts-audio")
    use_s3 = r2_via_s3()
    if not use_s3 and not shutil.which("wrangler"):
        raise SystemExit(
            "Need wrangler on PATH or R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY"
        )

    voices = args.only or ENGINE_VOICE_IDS
    for engine_voice_id in voices:
        if not engine_voice_id.startswith("de_"):
            raise SystemExit(
                f"this seed pass is German-only; refused {engine_voice_id!r}"
            )
        key = sample_key(engine_voice_id)
        exists = (
            object_exists_s3(key, bucket)
            if use_s3
            else object_exists_wrangler(key, bucket)
        )
        if exists and not args.force:
            print(f"skip upload {engine_voice_id} (object exists)")
            update_postgres(engine_voice_id, key)
            continue

        print(f"synthesize {engine_voice_id} on {torch_device}")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            result = synthesize(
                GERMAN_PHRASE,
                engine_voice_id,
                device=torch_device,
                outfile_name=f"sample-{engine_voice_id}.wav",
                word_timestamps=False,
            )
            wav = result.path
            mp3 = tmp_path / f"{engine_voice_id}.mp3"
            wav_to_mp3(wav, mp3)
            print(f"upload {key}")
            if use_s3:
                upload_s3(key, mp3, bucket)
            else:
                upload_wrangler(key, mp3, bucket)
        update_postgres(engine_voice_id, key)
        print(f"db ok {engine_voice_id}")

    print(f"done ({len(voices)} German voices)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
