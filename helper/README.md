# Helper

Local TTS helper: FastAPI + tray app for the packaged **prod** build.

APIs: `/health`, `/hardware`, `/models`, `/jobs` (incl. pause/resume), `/storage/*`, `/voice-samples/*`, `/synthesize`, `/youtube/*` (caption video export).

### YouTube export

Requires system **ffmpeg** + **ffprobe**, and Google OAuth client credentials:

- Env: `YOUTUBE_CLIENT_ID` + `YOUTUBE_CLIENT_SECRET`, or
- File: `youtube-oauth-client.json` in the helper data directory (installed-app client JSON).

Connect from the site (Playlists → Export to YouTube). Uploads are **unlisted** by default.

## Channels

| How you run it | `channel` | Website (deployed) |
|---|---|---|
| `uvicorn app.main:app` | `dev` | Treated as **not connected** (install prod) |
| Packaged binary / `HELPER_CHANNEL=prod` | `prod` | Connected if version ≥ site expectation |

## Dev (no tray)

Kokoro needs **Python 3.12** (`kokoro` does not support 3.14 yet). Prefer `uv`:

```bash
cd helper
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r requirements.txt
./scripts/ensure-torch.sh          # picks CUDA / ROCm / CPU torch+torchaudio wheel
./scripts/ensure-qwen.sh           # qwen-asr then qwen-tts --no-deps (transformers pin)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Important:** do not `uv pip install torch` from the default index after an AMD setup — that often pulls **NVIDIA CUDA** Torch, which cannot use an AMD GPU (Kitchen then stays on CPU). Always use `./scripts/ensure-torch.sh`.

### Torch runtime (CPU / NVIDIA / AMD)

Installable model ids: `kokoro-82m`, `qwen3-tts-0.6b`, and optional `qwen3-forcedaligner-0.6b` (word timelines). The **PyTorch wheel** must match the machine. `ensure-torch.sh` detects PCI vendor and installs:

| Machine | Wheel |
|---|---|
| NVIDIA | CUDA Torch |
| AMD on Linux | ROCm Torch |
| No discrete GPU | CPU Torch |

`GET /hardware` reports `compute_backend`, `device_name`, `torch_build`, `physical_gpus`, and `warnings` (e.g. AMD GPU + CUDA Torch mismatch). Kitchen shows those warnings. Force CPU via `PUT /hardware/force-cpu`.

AMD also needs working `/dev/kfd` (ROCm). If GPU access fails, add yourself to `render` and `video` and re-login:

```bash
sudo usermod -aG render,video "$USER"
```

On RDNA3 (e.g. RX 7600 / gfx1102), MIOpen's LSTM path hits `miopenStatusUnknownError`. The helper disables `torch.backends.cudnn` for GPU Kokoro runs so PyTorch native kernels are used instead (same approach as `2026/tts`).

### Tests

```bash
cd helper
source .venv/bin/activate
python -m unittest tests.test_hardware tests.test_processing_runs tests.test_qwen3_engine -v
python -m unittest tests.test_kokoro_models tests.test_jobs -v   # needs network + model download
```

## Prod tray (local smoke)

```bash
HELPER_CHANNEL=prod python -m app
```

## Linux package

```bash
./packaging/build-linux.sh
# → website/public/downloads/tts-helper-linux-x64 (+ .tar.gz)
./packaging/install-linux.sh ./dist/tts-helper
```

Windows / macOS installers are built by GitHub Actions on `helper-v*` tags.
