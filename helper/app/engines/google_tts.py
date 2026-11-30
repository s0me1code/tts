"""Google Cloud TTS via BYO service-account JSON (German catalog voices)."""

from __future__ import annotations

import json
import tempfile
from collections.abc import Callable
from pathlib import Path

from app.cloud_credentials import get_cloud_credentials
from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import GOOGLE_MODEL_ID
from app.paths import kind_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# engine_voice_id → (language_code, name)
GOOGLE_VOICES: dict[str, tuple[str, str]] = {
    "de-DE-Standard-A": ("de-DE", "de-DE-Standard-A"),
    "de-DE-Standard-B": ("de-DE", "de-DE-Standard-B"),
    "de-DE-Standard-C": ("de-DE", "de-DE-Standard-C"),
    "de-DE-Standard-D": ("de-DE", "de-DE-Standard-D"),
    "de-DE-Standard-E": ("de-DE", "de-DE-Standard-E"),
    "de-DE-Standard-F": ("de-DE", "de-DE-Standard-F"),
    "de-DE-Wavenet-A": ("de-DE", "de-DE-Wavenet-A"),
    "de-DE-Wavenet-B": ("de-DE", "de-DE-Wavenet-B"),
    "de-DE-Wavenet-C": ("de-DE", "de-DE-Wavenet-C"),
    "de-DE-Wavenet-D": ("de-DE", "de-DE-Wavenet-D"),
    "de-DE-Wavenet-E": ("de-DE", "de-DE-Wavenet-E"),
    "de-DE-Wavenet-F": ("de-DE", "de-DE-Wavenet-F"),
    "de-DE-Neural2-A": ("de-DE", "de-DE-Neural2-A"),
    "de-DE-Neural2-B": ("de-DE", "de-DE-Neural2-B"),
    "de-DE-Neural2-C": ("de-DE", "de-DE-Neural2-C"),
    "de-DE-Neural2-D": ("de-DE", "de-DE-Neural2-D"),
    "de-DE-Neural2-F": ("de-DE", "de-DE-Neural2-F"),
}


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    device: str = "cpu",
    outfile_name: str | None = None,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> SynthesisResult:
    del device
    if engine_voice_id not in GOOGLE_VOICES:
        raise UnknownVoiceError(engine_voice_id)
    creds = get_cloud_credentials("google")
    if creds is None:
        raise RuntimeError(
            f"{GOOGLE_MODEL_ID} requires Google credentials_json on the helper"
        )

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.1)

    language_code, voice_name = GOOGLE_VOICES[engine_voice_id]

    try:
        from google.cloud import texttospeech
    except ImportError as exc:
        raise RuntimeError(
            "google-cloud-texttospeech is not installed in the helper venv"
        ) from exc

    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".json", delete=False, encoding="utf-8"
    ) as handle:
        handle.write(creds["credentials_json"])
        cred_path = handle.name

    import os

    os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = cred_path
    client = texttospeech.TextToSpeechClient()
    synthesis_input = texttospeech.SynthesisInput(text=text)
    voice = texttospeech.VoiceSelectionParams(
        language_code=language_code, name=voice_name
    )
    audio_config = texttospeech.AudioConfig(
        audio_encoding=texttospeech.AudioEncoding.LINEAR16,
        sample_rate_hertz=24000,
    )
    response = client.synthesize_speech(
        input=synthesis_input, voice=voice, audio_config=audio_config
    )

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.85)

    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"google-{engine_voice_id}.wav"
    out_path = audio_dir / name
    # LINEAR16 raw PCM — wrap as WAV via soundfile
    import numpy as np
    import soundfile as sf

    pcm = np.frombuffer(response.audio_content, dtype=np.int16)
    sf.write(str(out_path), pcm, 24000)

    duration = len(pcm) / 24000.0
    timeline = _sentence_timeline(text, duration)
    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline), encoding="utf-8")
    if on_progress:
        on_progress(1.0)
    return SynthesisResult(path=out_path, timeline=timeline, timeline_path=timeline_path)


def _sentence_timeline(text: str, duration: float) -> dict:
    spans = split_sentences(text)
    timeline = Timeline(granularity="sentence")
    timeline.parts.append(PartSpan(start=0.0, end=duration))
    if spans and duration > 0:
        step = duration / len(spans)
        for i, (cs, ce) in enumerate(spans):
            start = i * step
            end = duration if i == len(spans) - 1 else (i + 1) * step
            timeline.marks.append(Mark(0, start, end, cs, ce, sentence=i))
    return timeline.to_json()
