"""Chatterbox multilingual TTS (Resemble AI) — curated defaults + cloned refs."""

from __future__ import annotations

import json
import uuid
from collections.abc import Callable
from pathlib import Path

import numpy as np
import soundfile as sf

from app.engines.common import (
    SynthesisCancelled,
    SynthesisResult,
    UnknownVoiceError,
)
from app.models_registry import (
    CHATTERBOX_MODEL_ID,
    ModelNotInstalledError,
    ensure_chatterbox_runtime,
    is_installed,
)
from app.paths import kind_dir, model_dir
from app.timeline import Mark, PartSpan, Timeline, split_sentences

# Curated built-in speakers (model default voice; no audio prompt).
CHATTERBOX_CURATED = frozenset({"de_default", "en_default"})

SAMPLE_RATE = 24_000

DEFAULT_SAMPLE_PHRASES: dict[str, str] = {
    "de": (
        "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. "
        "Er ließ auf dieser Suche auch viele kostbare Dinge zurück … "
        "Dinge, von denen er sich nicht trennen wollte."
    ),
    "en": (
        "Maybe that was the difference between a youth and a man. "
        "He was leaving many precious things behind in this pursuit, as well... "
        "things he was not willing to part with."
    ),
}


def refs_dir() -> Path:
    path = model_dir(CHATTERBOX_MODEL_ID) / "refs"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _ensure_perth_watermarker() -> None:
    """resemble-perth may leave PerthImplicitWatermarker as None without pkg_resources."""
    import perth

    if getattr(perth, "PerthImplicitWatermarker", None) is not None:
        return
    # Fallback so from_local() can construct the model for local synth/seed.
    perth.PerthImplicitWatermarker = perth.DummyWatermarker


def _ref_path(engine_voice_id: str) -> Path:
    return refs_dir() / f"{engine_voice_id}.wav"


def language_for_voice(engine_voice_id: str, language_id: str | None = None) -> str:
    if language_id:
        return language_id.lower()
    # Clones: cb_<lang>_<hex>
    parts = engine_voice_id.split("_")
    if len(parts) >= 3 and parts[0] == "cb" and len(parts[1]) == 2:
        return parts[1].lower()
    if engine_voice_id.startswith("de"):
        return "de"
    return "en"


def synthesize(
    text: str,
    engine_voice_id: str,
    *,
    device: str = "cpu",
    outfile_name: str | None = None,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
    language_id: str | None = None,
    audio_prompt_path: str | Path | None = None,
) -> SynthesisResult:
    if not is_installed(CHATTERBOX_MODEL_ID):
        raise ModelNotInstalledError(CHATTERBOX_MODEL_ID)
    ensure_chatterbox_runtime()
    _ensure_perth_watermarker()

    curated = engine_voice_id in CHATTERBOX_CURATED
    prompt: Path | None
    if audio_prompt_path is not None:
        prompt = Path(audio_prompt_path)
    elif curated:
        prompt = None
    else:
        prompt = _ref_path(engine_voice_id)
        if not prompt.is_file():
            raise UnknownVoiceError(engine_voice_id)

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.05)

    root = model_dir(CHATTERBOX_MODEL_ID)
    language = language_for_voice(engine_voice_id, language_id)
    prompt_arg = str(prompt) if prompt is not None else None

    try:
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        mtl_cls = ChatterboxMultilingualTTS
    except ImportError:
        mtl_cls = None

    if mtl_cls is not None:
        model = mtl_cls.from_local(str(root), device=device)
        wav = model.generate(
            text,
            language_id=language,
            audio_prompt_path=prompt_arg,
        )
    else:
        try:
            from chatterbox.tts import ChatterboxTTS
        except ImportError as exc:
            raise RuntimeError(
                "chatterbox-tts is not installed. "
                "pip install chatterbox-tts in the helper venv."
            ) from exc
        model = ChatterboxTTS.from_local(str(root), device=device)
        wav = model.generate(text, audio_prompt_path=prompt_arg)

    if should_cancel and should_cancel():
        raise SynthesisCancelled()
    if on_progress:
        on_progress(0.9)

    if hasattr(wav, "detach"):
        audio = np.asarray(wav.detach().cpu().numpy(), dtype=np.float32)
    else:
        audio = np.asarray(wav, dtype=np.float32)
    if audio.ndim > 1:
        audio = audio.squeeze()

    sr = int(getattr(model, "sr", SAMPLE_RATE))
    audio_dir = kind_dir("audio")
    audio_dir.mkdir(parents=True, exist_ok=True)
    name = outfile_name or f"chatterbox-{engine_voice_id}.wav"
    out_path = audio_dir / name
    sf.write(str(out_path), audio, sr)

    duration = len(audio) / float(sr)
    timeline = _sentence_timeline(text, duration)
    timeline_path = out_path.with_suffix(".timeline.json")
    timeline_path.write_text(json.dumps(timeline), encoding="utf-8")
    if on_progress:
        on_progress(1.0)
    return SynthesisResult(path=out_path, timeline=timeline, timeline_path=timeline_path)


def clone_voice(
    reference_bytes: bytes,
    *,
    language_id: str,
    sample_text: str | None = None,
    device: str = "cpu",
    name_hint: str | None = None,
) -> dict[str, str]:
    """Save a reference wav and synthesize one sample. No chapter jobs."""
    if not is_installed(CHATTERBOX_MODEL_ID):
        raise ModelNotInstalledError(CHATTERBOX_MODEL_ID)
    ensure_chatterbox_runtime()

    lang = language_id.lower().strip()
    if len(lang) != 2:
        raise ValueError(f"language_id must be a 2-letter code, got {language_id!r}")
    engine_voice_id = f"cb_{lang}_{uuid.uuid4().hex}"
    ref = _ref_path(engine_voice_id)
    ref.write_bytes(reference_bytes)

    phrase = sample_text or DEFAULT_SAMPLE_PHRASES.get(lang) or DEFAULT_SAMPLE_PHRASES["en"]
    outfile = f"clone-sample-{engine_voice_id}.wav"
    result = synthesize(
        phrase,
        engine_voice_id,
        device=device,
        outfile_name=outfile,
        language_id=lang,
        audio_prompt_path=ref,
    )
    return {
        "engine_voice_id": engine_voice_id,
        "language_id": lang,
        "name_hint": name_hint or "",
        "ref_path": str(ref),
        "sample_path": str(result.path),
    }


def ensure_ref_from_bytes(engine_voice_id: str, data: bytes) -> Path:
    path = _ref_path(engine_voice_id)
    path.write_bytes(data)
    return path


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
