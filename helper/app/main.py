"""FastAPI entrypoint: health, model install, synthesize."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.engines.kokoro import UnknownVoiceError, synthesize
from app.meta import helper_channel, helper_version
from app.models_registry import (
    ModelNotInstalledError,
    install_model,
    list_installed,
    uninstall_model,
)

app = FastAPI(title="TTS Helper", version=helper_version())

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://tts-some1code-projects.vercel.app",
        "https://tts-gamma-peach.vercel.app",
    ],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


class InstallBody(BaseModel):
    model_id: str = Field(min_length=1)


class SynthesizeBody(BaseModel):
    text: str = Field(min_length=1)
    engine_voice_id: str = Field(min_length=1)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "channel": helper_channel(),
        "version": helper_version(),
    }


@app.get("/models")
def models() -> dict[str, list[dict[str, str]]]:
    return {"installed": list_installed()}


@app.post("/models/install")
def models_install(body: InstallBody) -> dict[str, str]:
    try:
        path = install_model(body.model_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"model_id": body.model_id, "path": str(path)}


@app.delete("/models/{model_id}")
def models_uninstall(model_id: str) -> dict[str, str]:
    uninstall_model(model_id)
    return {"model_id": model_id, "status": "removed"}


@app.post("/synthesize")
def synthesize_route(body: SynthesizeBody) -> dict[str, str]:
    try:
        path = synthesize(body.text, body.engine_voice_id)
    except ModelNotInstalledError as exc:
        raise HTTPException(
            status_code=409,
            detail={"error": "model_not_installed", "model_id": exc.model_id},
        ) from exc
    except UnknownVoiceError as exc:
        raise HTTPException(
            status_code=400,
            detail={"error": "unknown_voice", "engine_voice_id": exc.engine_voice_id},
        ) from exc
    return {"path": str(path)}
