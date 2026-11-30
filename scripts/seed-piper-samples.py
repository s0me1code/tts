#!/usr/bin/env python3
"""Synthesize German Piper processed samples → R2 + Postgres."""

from __future__ import annotations

import argparse
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "helper"
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(HELPER))

from _sample_r2 import (  # noqa: E402
    load_dotenv,
    object_exists,
    r2_via_s3,
    update_postgres,
    upload,
    wav_to_mp3,
)

PIPER_MODEL_ID = "piper"
GERMAN_PHRASE = (
    "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
    "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
    "Dinge, von denen er sich nicht trennen wollte."
)
ENGINE_VOICE_IDS = [
    "de_DE-thorsten-medium",
    "de_DE-thorsten-high",
    "de_DE-thorsten_emotional-medium",
    "de_DE-kerstin-low",
    "de_DE-eva_k-x_low",
    "de_DE-ramona-low",
    "de_DE-pavoque-low",
    "de_DE-karlsson-low",
    "de_DE-mls-medium",
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--lang", default="de")
    args = parser.parse_args()
    if args.lang != "de":
        raise SystemExit("piper seed pack is German-only this pass")

    load_dotenv()
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")
    if not r2_via_s3() and not shutil.which("wrangler"):
        raise SystemExit("Need wrangler or R2_* keys")

    from app.engines.piper import synthesize
    from app.models_registry import is_installed

    if not is_installed(PIPER_MODEL_ID):
        raise SystemExit("install piper via the helper first")

    bucket = os.environ.get("R2_BUCKET", "tts-audio")
    for engine_voice_id in ENGINE_VOICE_IDS:
        key = f"voices/{PIPER_MODEL_ID}/{engine_voice_id}/processed.mp3"
        if object_exists(key, bucket) and not args.force:
            print(f"skip upload {engine_voice_id}")
            update_postgres(engine_voice_id, key)
            continue
        print(f"synthesize {engine_voice_id}")
        with tempfile.TemporaryDirectory() as tmp:
            result = synthesize(
                GERMAN_PHRASE,
                engine_voice_id,
                device="cpu",
                outfile_name=f"sample-{engine_voice_id}.wav",
            )
            mp3 = Path(tmp) / f"{engine_voice_id}.mp3"
            wav_to_mp3(result.path, mp3)
            upload(key, mp3, bucket)
        update_postgres(engine_voice_id, key)
        print(f"db ok {engine_voice_id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
