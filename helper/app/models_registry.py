"""Install / list / uninstall TTS models on this machine."""

from __future__ import annotations

import shutil
from pathlib import Path

from app.local_db import db
from app.paths import model_dir

KOKORO_MODEL_ID = "kokoro-82m"
KOKORO_HF_REPO = "hexgrad/Kokoro-82M"

QWEN_TTS_MODEL_ID = "qwen3-tts-0.6b"
QWEN_TTS_HF_REPO = "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"

QWEN_ALIGNER_MODEL_ID = "qwen3-forcedaligner-0.6b"
QWEN_ALIGNER_HF_REPO = "Qwen/Qwen3-ForcedAligner-0.6B"

PIPER_MODEL_ID = "piper"
PIPER_VOICES_HF_REPO = "rhasspy/piper-voices"

CHATTERBOX_MODEL_ID = "chatterbox"
CHATTERBOX_HF_REPO = "ResembleAI/chatterbox"

XTTS_MODEL_ID = "xtts-v2"
XTTS_HF_REPO = "coqui/XTTS-v2"

AZURE_MODEL_ID = "azure-neural-de"
GOOGLE_MODEL_ID = "google-tts-de"
POLLY_MODEL_ID = "polly-de"

LOCAL_MODEL_IDS = frozenset(
    {
        KOKORO_MODEL_ID,
        QWEN_TTS_MODEL_ID,
        QWEN_ALIGNER_MODEL_ID,
        PIPER_MODEL_ID,
        CHATTERBOX_MODEL_ID,
        XTTS_MODEL_ID,
    }
)

CLOUD_MODEL_IDS = frozenset(
    {AZURE_MODEL_ID, GOOGLE_MODEL_ID, POLLY_MODEL_ID}
)

KNOWN_MODEL_IDS = LOCAL_MODEL_IDS | CLOUD_MODEL_IDS

# Piper German voices flattened into voices/*.onnx after HF snapshot.
PIPER_GERMAN_VOICE_IDS = (
    "de_DE-thorsten-medium",
    "de_DE-thorsten-high",
    "de_DE-thorsten_emotional-medium",
    "de_DE-kerstin-low",
    "de_DE-eva_k-x_low",
    "de_DE-ramona-low",
    "de_DE-pavoque-low",
    "de_DE-karlsson-low",
    "de_DE-mls-medium",
)


class ModelNotInstalledError(Exception):
    def __init__(self, model_id: str) -> None:
        self.model_id = model_id
        super().__init__(f"model not installed: {model_id}")


def is_cloud_model(model_id: str) -> bool:
    return model_id in CLOUD_MODEL_IDS


def is_installed(model_id: str) -> bool:
    if model_id in CLOUD_MODEL_IDS:
        from app.cloud_credentials import cloud_model_ready

        return cloud_model_ready(model_id)

    with db() as conn:
        row = conn.execute(
            "SELECT 1 FROM installed_models WHERE model_id = ?",
            (model_id,),
        ).fetchone()
    if row is None:
        return False
    return model_dir(model_id).is_dir() and any(model_dir(model_id).iterdir())


def list_installed() -> list[dict[str, str]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT model_id, installed_at FROM installed_models ORDER BY model_id"
        ).fetchall()
    out: list[dict[str, str]] = []
    for row in rows:
        mid = str(row["model_id"])
        if mid in CLOUD_MODEL_IDS:
            continue
        if model_dir(mid).is_dir():
            out.append({"model_id": mid, "installed_at": str(row["installed_at"])})

    # Cloud packs appear as installed when BYO credentials are present.
    for mid in sorted(CLOUD_MODEL_IDS):
        if is_installed(mid):
            out.append({"model_id": mid, "installed_at": "cloud"})
    return out


def install_model(model_id: str) -> Path:
    if model_id not in KNOWN_MODEL_IDS:
        raise ValueError(f"unknown model: {model_id}")

    if model_id in CLOUD_MODEL_IDS:
        raise ValueError(
            f"{model_id} is a cloud pack — configure API credentials on the helper "
            "instead of downloading weights"
        )

    target = model_dir(model_id)
    if is_installed(model_id):
        return target

    target.mkdir(parents=True, exist_ok=True)
    if model_id == KOKORO_MODEL_ID:
        _download_kokoro(target)
    elif model_id == QWEN_TTS_MODEL_ID:
        _download_hf_repo(QWEN_TTS_HF_REPO, target)
    elif model_id == QWEN_ALIGNER_MODEL_ID:
        _download_hf_repo(QWEN_ALIGNER_HF_REPO, target)
    elif model_id == PIPER_MODEL_ID:
        _download_piper(target)
    elif model_id == CHATTERBOX_MODEL_ID:
        _download_hf_repo(CHATTERBOX_HF_REPO, target)
    elif model_id == XTTS_MODEL_ID:
        _download_hf_repo(XTTS_HF_REPO, target)
    else:
        raise ValueError(f"no installer for model: {model_id}")

    with db() as conn:
        conn.execute(
            """
            INSERT INTO installed_models (model_id)
            VALUES (?)
            ON CONFLICT(model_id) DO NOTHING
            """,
            (model_id,),
        )
    return target


def uninstall_model(model_id: str) -> None:
    if model_id in CLOUD_MODEL_IDS:
        from app.cloud_credentials import clear_cloud_credentials_for_model

        clear_cloud_credentials_for_model(model_id)
        return

    target = model_dir(model_id)
    if target.exists():
        shutil.rmtree(target)
    with db() as conn:
        conn.execute(
            "DELETE FROM installed_models WHERE model_id = ?",
            (model_id,),
        )


def _download_kokoro(target: Path) -> None:
    from huggingface_hub import snapshot_download

    snapshot_download(
        repo_id=KOKORO_HF_REPO,
        local_dir=str(target),
        allow_patterns=[
            "kokoro-v1_0.pth",
            "config.json",
            "voices/*.pt",
        ],
    )


def _download_hf_repo(repo_id: str, target: Path) -> None:
    from huggingface_hub import snapshot_download

    snapshot_download(
        repo_id=repo_id,
        local_dir=str(target),
    )


def _download_piper(target: Path) -> None:
    from huggingface_hub import snapshot_download

    raw = target / "_hf"
    voices_dir = target / "voices"
    voices_dir.mkdir(parents=True, exist_ok=True)
    raw.mkdir(parents=True, exist_ok=True)

    snapshot_download(
        repo_id=PIPER_VOICES_HF_REPO,
        local_dir=str(raw),
        allow_patterns=["de/de_DE/**"],
    )

    wanted = set(PIPER_GERMAN_VOICE_IDS)
    for onnx in raw.rglob("*.onnx"):
        voice_id = onnx.stem
        if voice_id not in wanted:
            continue
        dest = voices_dir / f"{voice_id}.onnx"
        cfg_src = Path(str(onnx) + ".json")
        if not cfg_src.is_file():
            cfg_src = onnx.with_suffix(".onnx.json")
        if not cfg_src.is_file():
            # HF layout: file.onnx + file.onnx.json
            cfg_src = onnx.parent / f"{onnx.name}.json"
        if not cfg_src.is_file():
            raise FileNotFoundError(f"missing Piper config for {voice_id}: {cfg_src}")
        shutil.copy2(onnx, dest)
        shutil.copy2(cfg_src, voices_dir / f"{voice_id}.onnx.json")

    missing = [
        vid
        for vid in PIPER_GERMAN_VOICE_IDS
        if not (voices_dir / f"{vid}.onnx").is_file()
    ]
    if missing:
        raise FileNotFoundError(f"Piper voices missing after download: {missing}")
