#!/usr/bin/env python3
"""Owner-seed Azure / Google / Polly German samples via helper BYO credentials.

Requires helper cloud credentials configured and catalog seeded.

  python scripts/seed-cloud-samples.py --provider azure
  python scripts/seed-cloud-samples.py --provider google --force
  python scripts/seed-cloud-samples.py --provider polly
"""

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

GERMAN_PHRASE = (
    "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
    "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
    "Dinge, von denen er sich nicht trennen wollte."
)

PROVIDERS = {
    "azure": {
        "model_id": "azure-neural-de",
        "voices": [
            "de-DE-KatjaNeural",
            "de-DE-ConradNeural",
            "de-DE-AmalaNeural",
            "de-DE-BerndNeural",
            "de-DE-ChristophNeural",
            "de-DE-ElkeNeural",
            "de-DE-GiselaNeural",
            "de-DE-KasperNeural",
            "de-DE-KillianNeural",
            "de-DE-KlarissaNeural",
            "de-DE-KlausNeural",
            "de-DE-LouisaNeural",
            "de-DE-MajaNeural",
            "de-DE-RalfNeural",
            "de-DE-TanjaNeural",
            "de-AT-IngridNeural",
            "de-AT-JonasNeural",
            "de-CH-LeniNeural",
            "de-CH-JanNeural",
        ],
    },
    "google": {
        "model_id": "google-tts-de",
        "voices": [
            "de-DE-Standard-A",
            "de-DE-Standard-B",
            "de-DE-Wavenet-A",
            "de-DE-Wavenet-B",
            "de-DE-Neural2-A",
            "de-DE-Neural2-B",
            "de-DE-Neural2-C",
            "de-DE-Neural2-D",
            "de-DE-Neural2-F",
        ],
    },
    "polly": {
        "model_id": "polly-de",
        "voices": ["Marlene", "Hans", "Vicki", "Daniel"],
    },
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--provider",
        required=True,
        choices=sorted(PROVIDERS),
    )
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    load_dotenv()
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")
    if not r2_via_s3() and not shutil.which("wrangler"):
        raise SystemExit("Need wrangler or R2_* keys")

    from app.engines import azure_tts, google_tts, polly_tts
    from app.models_registry import is_installed

    pack = PROVIDERS[args.provider]
    model_id = pack["model_id"]
    if not is_installed(model_id):
        raise SystemExit(
            f"{model_id} credentials not configured; "
            "PUT /cloud-credentials on the helper first"
        )

    engines = {
        "azure": azure_tts.synthesize,
        "google": google_tts.synthesize,
        "polly": polly_tts.synthesize,
    }
    synthesize = engines[args.provider]
    bucket = os.environ.get("R2_BUCKET", "tts-audio")

    for engine_voice_id in pack["voices"]:
        key = f"voices/{model_id}/{engine_voice_id}/processed.mp3"
        if object_exists(key, bucket) and not args.force:
            print(f"skip {engine_voice_id}")
            update_postgres(engine_voice_id, key)
            continue
        print(f"synthesize {engine_voice_id}")
        with tempfile.TemporaryDirectory() as tmp:
            result = synthesize(
                GERMAN_PHRASE,
                engine_voice_id,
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
