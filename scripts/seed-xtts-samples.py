#!/usr/bin/env python3
"""Seed XTTS-v2 curated speaker samples (non-commercial CPML)."""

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

MODEL_ID = "xtts-v2"
PHRASES = {
    "xtts_de_female": (
        "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
        "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
        "Dinge, von denen er sich nicht trennen wollte."
    ),
    "xtts_de_male": (
        "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
        "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
        "Dinge, von denen er sich nicht trennen wollte."
    ),
    "xtts_en_female": (
        "Maybe that was the difference between a youth and a man. "
        "He was leaving many precious things behind in this pursuit, as well... "
        "things he was not willing to part with."
    ),
    "xtts_en_male": (
        "Maybe that was the difference between a youth and a man. "
        "He was leaving many precious things behind in this pursuit, as well... "
        "things he was not willing to part with."
    ),
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--lang", choices=["de", "en", "all"], default="de")
    args = parser.parse_args()

    load_dotenv()
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg required")
    if not r2_via_s3() and not shutil.which("wrangler"):
        raise SystemExit("Need wrangler or R2_* keys")

    from app.engines.xtts import synthesize
    from app.hardware import resolve_selected, torch_device_for_backend
    from app.models_registry import is_installed

    if not is_installed(MODEL_ID):
        raise SystemExit("install xtts-v2 via the helper first")

    device = torch_device_for_backend(resolve_selected()["compute_backend"])
    voices = list(PHRASES)
    if args.lang == "de":
        voices = [v for v in voices if "_de_" in v]
    elif args.lang == "en":
        voices = [v for v in voices if "_en_" in v]

    bucket = os.environ.get("R2_BUCKET", "tts-audio")
    for engine_voice_id in voices:
        key = f"voices/{MODEL_ID}/{engine_voice_id}/processed.mp3"
        if object_exists(key, bucket) and not args.force:
            print(f"skip {engine_voice_id}")
            update_postgres(engine_voice_id, key)
            continue
        print(f"synthesize {engine_voice_id}")
        with tempfile.TemporaryDirectory() as tmp:
            result = synthesize(
                PHRASES[engine_voice_id],
                engine_voice_id,
                device=device,
                outfile_name=f"sample-{engine_voice_id}.wav",
            )
            mp3 = Path(tmp) / f"{engine_voice_id}.mp3"
            wav_to_mp3(result.path, mp3)
            upload(key, mp3, bucket)
        update_postgres(engine_voice_id, key)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
