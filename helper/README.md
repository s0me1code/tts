# Helper

Local TTS helper: FastAPI `/health` + tray app for the packaged **prod** build.

## Channels

| How you run it | `channel` | Website (deployed) |
|---|---|---|
| `uvicorn app.main:app` | `dev` | Treated as **not connected** (install prod) |
| Packaged binary / `HELPER_CHANNEL=prod` | `prod` | Connected if version ≥ site expectation |

`/health` → `{"status":"ok","channel":"…","version":"…"}` (version from `VERSION`).

## Dev (no tray)

Kokoro needs **Python 3.12** (`kokoro` does not support 3.14 yet). Prefer `uv`:

```bash
cd helper
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Kokoro install / synth tests

Real Hugging Face download + local synthesize (CPU). Needs network and `espeak-ng` for some languages.

```bash
cd helper
source .venv/bin/activate
python -m unittest tests.test_kokoro_models -v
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
