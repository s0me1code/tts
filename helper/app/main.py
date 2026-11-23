"""Minimal FastAPI entrypoint. Health only — no TTS logic yet."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.meta import helper_channel, helper_version

app = FastAPI(title="TTS Helper", version=helper_version())

# Browser → local helper /health (dev Next + production Vercel aliases only).
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://tts-some1code-projects.vercel.app",
        "https://tts-gamma-peach.vercel.app",
    ],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "channel": helper_channel(),
        "version": helper_version(),
    }
