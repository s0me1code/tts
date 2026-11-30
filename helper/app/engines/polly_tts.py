"""Amazon Polly via BYO AWS keys (German catalog voices)."""

from __future__ import annotations

import json
from collections.abc import Callable

from app.cloud_credentials import get_cloud_credentials
from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import POLLY_MODEL_ID
from app.paths import kind_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# engine_voice_id → (VoiceId, Engine)
POLLY_VOICES: dict[str, tuple[str, str]] = {
    "Marlene": ("Marlene", "standard"),
    "Hans": ("Hans", "standard"),
    "Vicki": ("Vicki", "neural"),
    "Daniel": ("Daniel", "neural"),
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
    if engine_voice_id not in POLLY_VOICES:
        raise UnknownVoiceError(engine_voice_id)
    creds = get_cloud_credentials("polly")
    if creds is None:
        raise RuntimeError(
            f"{POLLY_MODEL_ID} requires AWS Polly credentials on the helper"
        )

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.1)

    try:
        import boto3
    except ImportError as exc:
        raise RuntimeError("boto3 is not installed in the helper venv") from exc

    voice_id, engine = POLLY_VOICES[engine_voice_id]
    client = boto3.client(
        "polly",
        aws_access_key_id=creds["access_key_id"],
        aws_secret_access_key=creds["secret_access_key"],
        region_name=creds["region"],
    )
    response = client.synthesize_speech(
        Text=text,
        OutputFormat="pcm",
        VoiceId=voice_id,
        Engine=engine,
        SampleRate="24000",
    )
    audio_stream = response["AudioStream"].read()

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.85)

    import numpy as np
    import soundfile as sf

    pcm = np.frombuffer(audio_stream, dtype=np.int16)
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"polly-{engine_voice_id}.wav"
    out_path = audio_dir / name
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
