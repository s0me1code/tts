# Affordable TTS voices roadmap

Living source of truth for browse-first affordable voice comparison. Update the **Status** column when a phase finishes. Re-check cloud pricing pages when implementing or refreshing free-tier copy.

## Goal

Make the site the place to **browse and compare affordable TTS voices**.

- **Local open models:** full helper install + Kitchen synthesis.
- **Cloud providers:** curated catalog cards, owner-seeded sample audio in R2, free-tier honesty on the card, outbound “try live” links.
- **Cloud chapter processing:** user-owned API keys (BYO), later phase — never bill owner quota for all users.

## Product rules

- Catalog voices stay **owner-curated**. Chatterbox user clones (reference + sample only) are allowed with private/public visibility.
- German-first for new **processed sample** seeding; other languages expand later.
- Cloud: browse samples first; BYO-key Kitchen synth later.
- XTTS: personal/NC badge; skip for commercial deployment if needed.

## Inclusion

| Source | Kind | Catalog? | Helper synth? | Notes |
| --- | --- | --- | --- | --- |
| Kokoro-82M | local | yes | yes | Done |
| Qwen3-TTS | local | yes | yes | Done (German samples seeded) |
| Piper (piper1-gpl) | local | yes | yes | German voices first; check each `MODEL_CARD` |
| Chatterbox | local | yes | yes | Curated defaults + Clone page (sample only; Kitchen for chapters) |
| Coqui XTTS-v2 | local NC | yes | yes | Curated refs; non-commercial license |
| Azure Speech | cloud | yes | BYO later | Owner-seed samples |
| Google Cloud TTS | cloud | yes | BYO later | Owner-seed samples |
| Amazon Polly | cloud | yes | BYO later | Owner-seed samples |
| Edge Read Aloud | — | no | no | Compare elsewhere (no API) |
| edge-tts | — | no | no | Unofficial / ToS risk |

## Free tiers (external / local cost)

Re-verify before shipping card copy:

### Azure Speech (F0)

- **0.5M** neural TTS characters / month
- ~20 TTS transactions / 60 seconds
- Batch synthesis not available on F0
- Over quota on F0 → reject/throttle (stay on F0 to avoid surprise S0 billing)
- Try: [Voice Gallery](https://speech.microsoft.com/portal/voicegallery)

### Google Cloud TTS

Billing must be enabled; monthly free then pay-as-you-go:

- **Standard:** ~4M characters / month free
- **WaveNet / Neural2 / Polyglot:** ~1M characters / month free
- **Chirp 3 HD:** ~1M characters / month free (higher overage)
- New accounts: up to **$300** Google Cloud credits (time-limited)
- Try: [cloud.google.com/text-to-speech](https://cloud.google.com/text-to-speech)

### Amazon Polly

- **Standard:** 5M characters / month free (classic free-tier style, ongoing)
- **Neural:** 1M characters / month for first **12 months**
- **Long-Form:** 0.5M / month for first 12 months
- **Generative:** 0.1M / month for first 12 months
- New AWS accounts (from mid-2025): Free Tier **credit** model may replace classic allowances — document both
- Try: [aws.amazon.com/polly](https://aws.amazon.com/polly/)

### Local open (Piper / Chatterbox / Qwen / Kokoro)

- **$0** per character after disk / GPU; no cloud meter

### XTTS-v2

- **$0** local compute; **Coqui CPML non-commercial** — not free for any commercial product use

## Architecture

```
Local:  catalog seed → helper engine → Kitchen jobs
                 ↘ seed-*-samples.py → R2 → Browse Voices

Cloud:  catalog seed (engine=azure|google|polly)
                 ↘ owner one-time API synth → R2 samples
                 ↘ free-tier blurb on card
        later: user BYO keys → Kitchen / helper cloud synth
```

Conventions:

| Field | Role |
| --- | --- |
| `model_id` | Installable weights slug **or** logical cloud pack id |
| `engine` | `kokoro`, `qwen3`, `piper`, `chatterbox`, `xtts`, `azure`, `google`, `polly` |
| `engine_voice_id` | Unique speaker key (DB unique) |
| Sample R2 key | `voices/{model_id}/{engine_voice_id}/processed.mp3` |

Local engines: `helper/app/engines/<name>.py`, `models_registry.py`, `jobs.py`, `website/db/<engine>-voices.ts`, `seed*Catalog`, `scripts/seed-*-samples.py`.

External packs: same Postgres rows; `sizeBytes=0` or metadata-only; no helper download; sample scripts use owner env keys.

## Phases

| # | Phase | Status |
| --- | --- | --- |
| 0 | This roadmap doc | done |
| 1 | Piper local + German catalog + samples | done (catalog + engine + `scripts/seed-piper-samples.py`) |
| 2 | Browse affordability UX (local / cloud / nc + free-tier blurb) | done |
| 3 | Azure German neural external pack | done (catalog + `scripts/seed-cloud-samples.py --provider azure`) |
| 4 | Google German external pack | done (catalog + cloud seed script) |
| 5 | Polly German external pack | done (catalog + cloud seed script) |
| 6 | Chatterbox local | done (catalog + engine + Clone page + `seed-chatterbox-samples.py`) |
| 7 | XTTS-v2 curated NC | done (catalog + engine + seed script) |
| 8 | Cloud BYO-key Kitchen | done (helper `/cloud-credentials` + Local → Models panel + job dispatch) |
| 9 | Expand non-German samples | done (`seed-qwen-samples.py --lang`, `seed-xtts-samples.py --lang`) |

## Success criteria (each phase)

- Catalog seed idempotent; Browse Voices lists new cards with playable processed samples when seeded
- Local: model installable on helper; Kitchen job produces audio for ≥1 German voice
- External: no helper download; sample from R2; card states free chars/month honestly
- This file’s Status column updated when the phase finishes

## Out of scope

- edge-tts / Edge Read Aloud as product voices
- User cloning on engines other than Chatterbox
- Paying owner cloud quota for all users’ chapter processing
