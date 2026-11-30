"""Install / list / uninstall TTS models on this machine."""

from __future__ import annotations

import importlib
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

from tqdm.auto import tqdm as tqdm_auto

from app.local_db import db
from app.paths import model_dir

ProgressCb = Callable[[float, str], None]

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


def _report(on_progress: ProgressCb | None, value: float, detail: str = "") -> None:
    if on_progress is None:
        return
    on_progress(max(0.0, min(1.0, value)), detail)


def _tqdm_class_for(on_progress: ProgressCb | None, lo: float, hi: float, detail: str):
    if on_progress is None:
        return None

    class _ProgressTqdm(tqdm_auto):  # type: ignore[misc, valid-type]
        def update(self, n: float = 1) -> bool | None:  # type: ignore[override]
            result = super().update(n)
            total = float(self.total or 0)
            if total > 0:
                frac = float(self.n) / total
                _report(on_progress, lo + (hi - lo) * frac, detail)
            return result

    return _ProgressTqdm


def install_model(
    model_id: str,
    *,
    on_progress: ProgressCb | None = None,
) -> Path:
    if model_id not in KNOWN_MODEL_IDS:
        raise ValueError(f"unknown model: {model_id}")

    if model_id in CLOUD_MODEL_IDS:
        raise ValueError(
            f"{model_id} is a cloud pack — configure API credentials on the helper "
            "instead of downloading weights"
        )

    target = model_dir(model_id)
    already = is_installed(model_id)
    _report(on_progress, 0.02, "starting")

    if not already:
        target.mkdir(parents=True, exist_ok=True)
        _report(on_progress, 0.05, "downloading weights")
        if model_id == KOKORO_MODEL_ID:
            _download_kokoro(target, on_progress=on_progress)
        elif model_id == QWEN_TTS_MODEL_ID:
            _download_hf_repo(QWEN_TTS_HF_REPO, target, on_progress=on_progress)
        elif model_id == QWEN_ALIGNER_MODEL_ID:
            _download_hf_repo(QWEN_ALIGNER_HF_REPO, target, on_progress=on_progress)
        elif model_id == PIPER_MODEL_ID:
            _download_piper(target, on_progress=on_progress)
        elif model_id == CHATTERBOX_MODEL_ID:
            _download_hf_repo(CHATTERBOX_HF_REPO, target, on_progress=on_progress)
        elif model_id == XTTS_MODEL_ID:
            _download_hf_repo(XTTS_HF_REPO, target, on_progress=on_progress)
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
        _report(on_progress, 0.9, "weights ready")
    else:
        _report(on_progress, 0.7, "weights already present")

    # Weights-only install left engines import-broken; always ensure runtime pkgs.
    if model_id == CHATTERBOX_MODEL_ID:
        _report(on_progress, 0.92, "ensuring chatterbox runtime")
        ensure_chatterbox_runtime()
    elif model_id == XTTS_MODEL_ID:
        _report(on_progress, 0.92, "ensuring Coqui TTS runtime")
        ensure_python_package("TTS", "TTS", no_deps=True)

    _report(on_progress, 1.0, "done")
    return target


# chatterbox-tts pins torch==2.6 — install the wheel without deps, then these.
_CHATTERBOX_RUNTIME_DEPS = (
    "resemble-perth>=1.0.0",  # import name: perth (not the unrelated `perth` PyPI pkg)
    "setuptools<81",  # resemble-perth needs pkg_resources (removed in setuptools 81+)
    "diffusers==0.29.0",
    "conformer==0.3.2",
    "s3tokenizer",
    "pykakasi==2.3.0",
    "pyloudnorm",
    "omegaconf",
    "spacy-pkuseg",
)


def _uv_or_pip_install(*packages: str, no_deps: bool = False) -> None:
    if not packages:
        return
    uv = shutil.which("uv")
    if uv:
        cmd = [uv, "pip", "install", *packages, "--python", sys.executable]
    else:
        cmd = [sys.executable, "-m", "pip", "install", *packages]
    if no_deps:
        cmd.append("--no-deps")
    try:
        subprocess.run(cmd, check=True, capture_output=True, text=True)
    except subprocess.CalledProcessError as exc:
        detail = (exc.stderr or exc.stdout or "").strip()
        raise RuntimeError(
            f"failed to install {' '.join(packages)}: {detail or exc}"
        ) from exc
    importlib.invalidate_caches()


def ensure_python_package(
    dist_name: str,
    import_name: str,
    *,
    no_deps: bool = False,
) -> None:
    """Install a PyPI package into this interpreter if `import_name` is missing."""
    try:
        importlib.import_module(import_name)
        return
    except ImportError:
        pass

    _uv_or_pip_install(dist_name, no_deps=no_deps)
    try:
        importlib.import_module(import_name)
    except ImportError as exc:
        raise RuntimeError(
            f"installed {dist_name} but still cannot import {import_name}"
        ) from exc


def ensure_chatterbox_runtime() -> None:
    """Ensure chatterbox imports without downgrading the helper torch stack."""
    try:
        importlib.import_module("chatterbox.mtl_tts")
        return
    except ImportError:
        pass
    try:
        importlib.import_module("chatterbox.tts")
        return
    except ImportError:
        pass

    _uv_or_pip_install("chatterbox-tts", no_deps=True)
    _uv_or_pip_install(*_CHATTERBOX_RUNTIME_DEPS)
    try:
        importlib.import_module("chatterbox.mtl_tts")
    except ImportError:
        try:
            importlib.import_module("chatterbox.tts")
        except ImportError as exc:
            raise RuntimeError(
                "chatterbox-tts is installed but still cannot import; "
                "try: uv pip install chatterbox-tts --python .venv/bin/python --no-deps"
            ) from exc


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


def _download_kokoro(
    target: Path,
    *,
    on_progress: ProgressCb | None = None,
) -> None:
    from huggingface_hub import snapshot_download

    tqdm_class = _tqdm_class_for(on_progress, 0.05, 0.88, "downloading Kokoro")
    kwargs = {}
    if tqdm_class is not None:
        kwargs["tqdm_class"] = tqdm_class
    snapshot_download(
        repo_id=KOKORO_HF_REPO,
        local_dir=str(target),
        allow_patterns=[
            "kokoro-v1_0.pth",
            "config.json",
            "voices/*.pt",
        ],
        **kwargs,
    )


def _download_hf_repo(
    repo_id: str,
    target: Path,
    *,
    on_progress: ProgressCb | None = None,
) -> None:
    from huggingface_hub import snapshot_download

    tqdm_class = _tqdm_class_for(on_progress, 0.05, 0.88, f"downloading {repo_id}")
    kwargs = {}
    if tqdm_class is not None:
        kwargs["tqdm_class"] = tqdm_class
    snapshot_download(
        repo_id=repo_id,
        local_dir=str(target),
        **kwargs,
    )


def _download_piper(
    target: Path,
    *,
    on_progress: ProgressCb | None = None,
) -> None:
    from huggingface_hub import snapshot_download

    raw = target / "_hf"
    voices_dir = target / "voices"
    voices_dir.mkdir(parents=True, exist_ok=True)
    raw.mkdir(parents=True, exist_ok=True)

    tqdm_class = _tqdm_class_for(on_progress, 0.05, 0.8, "downloading Piper voices")
    kwargs = {}
    if tqdm_class is not None:
        kwargs["tqdm_class"] = tqdm_class
    snapshot_download(
        repo_id=PIPER_VOICES_HF_REPO,
        local_dir=str(raw),
        allow_patterns=["de/de_DE/**"],
        **kwargs,
    )
    _report(on_progress, 0.82, "flattening Piper voices")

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
