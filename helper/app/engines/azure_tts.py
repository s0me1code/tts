"""Azure Neural TTS via BYO Speech key (German catalog voices)."""

from __future__ import annotations

import json
from collections.abc import Callable

from app.cloud_credentials import get_cloud_credentials
from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import AZURE_MODEL_ID
from app.paths import kind_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

SAMPLE_RATE = 24_000

# engine_voice_id → Azure short name
AZURE_VOICES = {
    "de-DE-KatjaNeural": "de-DE-KatjaNeural",
    "de-DE-ConradNeural": "de-DE-ConradNeural",
    "de-DE-AmalaNeural": "de-DE-AmalaNeural",
    "de-DE-BerndNeural": "de-DE-BerndNeural",
    "de-DE-ChristophNeural": "de-DE-ChristophNeural",
    "de-DE-ElkeNeural": "de-DE-ElkeNeural",
    "de-DE-GiselaNeural": "de-DE-GiselaNeural",
    "de-DE-KasperNeural": "de-DE-KasperNeural",
    "de-DE-KillianNeural": "de-DE-KillianNeural",
    "de-DE-KlarissaNeural": "de-DE-KlarissaNeural",
    "de-DE-KlausNeural": "de-DE-KlausNeural",
    "de-DE-LouisaNeural": "de-DE-LouisaNeural",
    "de-DE-MajaNeural": "de-DE-MajaNeural",
    "de-DE-RalfNeural": "de-DE-RalfNeural",
    "de-DE-TanjaNeural": "de-DE-TanjaNeural",
    "de-AT-IngridNeural": "de-AT-IngridNeural",
    "de-AT-JonasNeural": "de-AT-JonasNeural",
    "de-CH-LeniNeural": "de-CH-LeniNeural",
    "de-CH-JanNeural": "de-CH-JanNeural",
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
    if engine_voice_id not in AZURE_VOICES:
        raise UnknownVoiceError(engine_voice_id)
    creds = get_cloud_credentials("azure")
    if creds is None:
        raise RuntimeError(
            f"{AZURE_MODEL_ID} requires Azure Speech credentials on the helper"
        )

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.1)

    import urllib.error
    import urllib.request

    region = creds["speech_region"]
    key = creds["speech_key"]
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    ssml = (
        "<speak version='1.0' xml:lang='de-DE'>"
        f"<voice name='{engine_voice_id}'>{_xml_escape(text)}</voice>"
        "</speak>"
    )
    req = urllib.request.Request(
        url,
        data=ssml.encode("utf-8"),
        headers={
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm",
            "User-Agent": "tts-helper",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            wav_bytes = resp.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Azure TTS HTTP {exc.code}: {body}") from exc

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.8)

    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"azure-{engine_voice_id}.wav"
    out_path = audio_dir / name
    out_path.write_bytes(wav_bytes)

    duration = _wav_duration_from_bytes(wav_bytes)
    timeline = _sentence_timeline(text, duration)
    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline), encoding="utf-8")
    if on_progress:
        on_progress(1.0)
    return SynthesisResult(path=out_path, timeline=timeline, timeline_path=timeline_path)


def _xml_escape(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )


def _wav_duration_from_bytes(data: bytes) -> float:
    import io
    import wave

    with wave.open(io.BytesIO(data), "rb") as wav_file:
        frames = wav_file.getnframes()
        rate = wav_file.getframerate() or SAMPLE_RATE
        return frames / float(rate)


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
