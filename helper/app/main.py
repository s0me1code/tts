"""Minimal FastAPI entrypoint. Health only — no TTS logic yet."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.meta import helper_channel, helper_version

app = FastAPI(title="TTS Helper", version=helper_version())

# Browser → local helper /health (dev Next + deployed Vercel preview/prod).
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    # Deployed Next (Vercel + anonymous tmp.now previews).
    allow_origin_regex=r"https://.*\.(vercel\.app|tmp\.now)",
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
