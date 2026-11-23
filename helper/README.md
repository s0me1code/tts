# Helper

Local TTS helper: FastAPI `/health` + tray app for the packaged **prod** build.

## Channels

| How you run it | `channel` | Website (deployed) |
|---|---|---|
| `uvicorn app.main:app` | `dev` | Treated as **not connected** (install prod) |
| Packaged binary / `HELPER_CHANNEL=prod` | `prod` | Connected if version ≥ site expectation |

`/health` → `{"status":"ok","channel":"…","version":"…"}` (version from `VERSION`).

## Dev (no tray)

```bash
cd helper
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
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
