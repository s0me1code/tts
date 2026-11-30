# TTS

Local monorepo for the TTS product.

## Parts

- **`website/`** — Next.js app (Tailwind + shadcn/ui). Run with `pnpm` from that directory.
- **`helper/`** — Python FastAPI local helper (models, jobs, hardware).

## Quick start

```bash
# Helper (terminal 1) — Python 3.12 required for Kokoro
cd helper
uv venv --python 3.12 .venv && source .venv/bin/activate
uv pip install -r requirements.txt
./scripts/ensure-torch.sh   # CUDA / ROCm / CPU based on your GPU
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Website (terminal 2)
cd website
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The header shows helper status. Deployed sites only accept a **prod** helper (`channel=prod`); plain `uvicorn` is `dev` and triggers an install prompt.

### Kokoro processed samples

After the catalog is seeded and `kokoro-82m` is installed locally:

```bash
# Needs ffmpeg, DATABASE_URL, and either wrangler (logged in) or
# R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY (+ R2_BUCKET)
# Phrase text matches each voice language (a/b/j/z/e/f/h/i/p).
python scripts/seed-kokoro-samples.py
# Re-synthesize all languages after phrase changes:
python scripts/seed-kokoro-samples.py --force
```

### Qwen3 processed samples

Install `qwen3-tts-0.6b` via the helper first. Seeding is **GPU-only** (aborts on CPU). Default language is German; expand with `--lang`:

```bash
python scripts/seed-qwen-samples.py
python scripts/seed-qwen-samples.py --lang en --lang fr
python scripts/seed-qwen-samples.py --lang all --force
```

Optional word timelines use a separate install: `qwen3-forcedaligner-0.6b` (Kitchen toggle per job).

### More engines (see `docs/voices-affordable-roadmap.md`)

```bash
# Local
python scripts/seed-piper-samples.py
python scripts/seed-xtts-samples.py --lang de
# Chatterbox: no sample seed — cloning screen later

# Cloud (configure BYO keys on Local → Models first)
python scripts/seed-cloud-samples.py --provider azure
python scripts/seed-cloud-samples.py --provider google
python scripts/seed-cloud-samples.py --provider polly
```

Website sample streaming also needs those `R2_*` keys in `website/.env.local` (or the root `.env`).

Build/install Linux prod helper: `helper/packaging/build-linux.sh` then download from `/downloads/` on the site (or run `helper/packaging/install-linux.sh`).
