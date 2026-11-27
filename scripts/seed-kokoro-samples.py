#!/usr/bin/env python3
"""Synthesize Kokoro processed samples, upload to R2, set Postgres keys.

Requires:
  - Kokoro-82M installed in the helper data dir
  - ffmpeg on PATH
  - DATABASE_URL
  - Either wrangler (logged in) or R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY

Usage (from repo root):
  cd helper && source .venv/bin/activate
  cd .. && python scripts/seed-kokoro-samples.py
  python scripts/seed-kokoro-samples.py --force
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
# Same meaning per Kokoro lang_code (first letter of engine_voice_id).
PHRASE_BY_PREFIX: dict[str, str] = {
    "a": (
        "Maybe that was the difference between a youth and a man. "
        "He was leaving many precious things behind in this pursuit, as well... "
        "things he was not willing to part with."
    ),
    "b": (
        "Maybe that was the difference between a youth and a man. "
        "He was leaving many precious things behind in this pursuit, as well... "
        "things he was not willing to part with."
    ),
    "j": (
        "もしかすると、それが若者と大人の違いだったのかもしれない。"
        "この追求の中で、彼は多くの大切なものを後ろに残していくことになった……"
        "手放したくないものまでも。"
    ),
    "z": (
        "或许，那就是少年与男人之间的差别。"
        "在这场追求中，他也正把许多珍贵的东西留在身后……"
        "那些他并不愿割舍的东西。"
    ),
    "e": (
        "Tal vez esa era la diferencia entre un joven y un hombre. "
        "Dejaba atrás muchas cosas preciosas en esta búsqueda también... "
        "cosas de las que no estaba dispuesto a desprenderse."
    ),
    "f": (
        "Peut-être que c'était là la différence entre un jeune et un homme. "
        "Il laissait derrière lui bien des choses précieuses dans cette quête aussi... "
        "des choses dont il n'était pas prêt à se séparer."
    ),
    "h": (
        "शायद यही एक जवान और एक मर्द के बीच का फर्क था। "
        "इस खोज में वह कई क़ीमती चीज़ें पीछे छोड़ रहा था… "
        "चीज़ें जिन्हें छोड़ने को वह तैयार नहीं था।"
    ),
    "i": (
        "Forse quella era la differenza tra un giovane e un uomo. "
        "Lasciava dietro di sé molte cose preziose in questo inseguimento, anche... "
        "cose da cui non era disposto a separarsi."
    ),
    "p": (
        "Talvez aquela fosse a diferença entre um jovem e um homem. "
        "Ele estava deixando para trás muitas coisas preciosas nessa busca também... "
        "coisas das quais não estava disposto a se despedir."
    ),
}


def phrase_for_voice(engine_voice_id: str) -> str:
    prefix = engine_voice_id[:1]
    phrase = PHRASE_BY_PREFIX.get(prefix)
    if phrase is None:
        raise ValueError(f"no sample phrase for Kokoro prefix {prefix!r} ({engine_voice_id})")
    return phrase


KOKORO_MODEL_ID = "kokoro-82m"

ENGINE_VOICE_IDS = [
    "af_heart",
    "af_alloy",
    "af_aoede",
    "af_bella",
    "af_jessica",
    "af_kore",
    "af_nicole",
    "af_nova",
    "af_river",
    "af_sarah",
    "af_sky",
    "am_adam",
    "am_echo",
    "am_eric",
    "am_fenrir",
    "am_liam",
    "am_michael",
    "am_onyx",
    "am_puck",
    "am_santa",
    "bf_alice",
    "bf_emma",
    "bf_isabella",
    "bf_lily",
    "bm_daniel",
    "bm_fable",
    "bm_george",
    "bm_lewis",
    "jf_alpha",
    "jf_gongitsune",
    "jf_nezumi",
    "jf_tebukuro",
    "jm_kumo",
    "zf_xiaobei",
    "zf_xiaoni",
    "zf_xiaoxiao",
    "zf_xiaoyi",
    "zm_yunjian",
    "zm_yunxi",
    "zm_yunxia",
    "zm_yunyang",
    "ef_dora",
    "em_alex",
    "em_santa",
    "ff_siwis",
    "hf_alpha",
    "hf_beta",
    "hm_omega",
    "hm_psi",
    "if_sara",
    "im_nicola",
    "pf_dora",
    "pm_alex",
    "pm_santa",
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
    return f"voices/{KOKORO_MODEL_ID}/{engine_voice_id}/processed.mp3"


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
                raise RuntimeError(f"no voice row for {engine_voice_id}; seed catalog first")
        conn.commit()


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
        help="Limit to one or more engine_voice_id values (repeatable)",
    )
    args = parser.parse_args()
    load_dotenv()

    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")

    sys.path.insert(0, str(HELPER))
    from app.engines.kokoro import synthesize  # noqa: E402
    from app.models_registry import is_installed  # noqa: E402

    if not is_installed(KOKORO_MODEL_ID):
        raise SystemExit(
            f"{KOKORO_MODEL_ID} is not installed; install via the helper first"
        )

    bucket = os.environ.get("R2_BUCKET", "tts-audio")
    use_s3 = r2_via_s3()
    if not use_s3 and not shutil.which("wrangler"):
        raise SystemExit(
            "Need wrangler on PATH or R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY"
        )

    voices = args.only or ENGINE_VOICE_IDS
    for engine_voice_id in voices:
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

        phrase = phrase_for_voice(engine_voice_id)
        print(f"synthesize {engine_voice_id} ({engine_voice_id[:1]})")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            result = synthesize(
                phrase,
                engine_voice_id,
                outfile_name=f"sample-{engine_voice_id}.wav",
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

    print(f"done ({len(voices)} voices)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
