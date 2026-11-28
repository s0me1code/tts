# Kitchen tests

Each row is a behavior the Kitchen must pass under TDD. Real helper, real installed Kokoro when required, real synthesize. No mocks.

**Kitchen purpose:** process content with chosen voice(s). Source pane supports **Paste** (free text) and **Source** (Saved pick → chapters x–y via helper fetch). Voices may be **mixed** (round-robin chapter distribution across selected voices; each voice is a Queue group) or **dual language** (same chapter numbers from two sources/languages — mutually exclusive with mix). Layout: Voices | Source | Queue (Player → Latest → Queue).

**Device rule:** the helper detects what this machine can run, reports it, and picks a default. The website shows whether the job will use **GPU** or **CPU** (and which vendor when known). Users may override to CPU. Auto preference: GPU if usable, else CPU.

## Processing run records (speed data)

Every finished Kitchen job writes one **processing run**. These rows feed voice **speed** (seconds per 1,000 words), matching the brief: total processing seconds ÷ total words.

### Naming (locked for this slice)

| Avoid | Use | Why |
|---|---|---|
| process / process_record | `ProcessingRun` | Matches “processed” language; one row = one completed (or failed) job |
| device_kind | `compute_backend` | `cpu` \| `cuda` \| `rocm` \| `mps` — what the runtime actually used |
| device_model | `device_name` | Human label (e.g. `AMD Radeon RX 7900 XT`). Avoid “model” — that word means TTS model |
| time_took | `duration_seconds` | Aligns with brief “processing seconds”; store a float/number of seconds |
| — | `word_count` | Required for speed math |
| — | `voice_id` | Which catalog voice was used |
| — | `model_id` | Which TTS model weights ran (e.g. `kokoro-82m`) |
| — | `status` | `succeeded` \| `failed` \| `cancelled` — only `succeeded` enter speed averages |
| — | `started_at` / `finished_at` | Audit + derive duration if needed |
| — | `text` | Source text for Kitchen playback / Latest list |
| — | `audio_path` | Local WAV path when status is succeeded |

Suggested shape:

```
ProcessingRun:
  id, voice_id, model_id,
  word_count, duration_seconds,
  compute_backend, device_name,
  status, started_at, finished_at,
  text, audio_path
```

**Speed:** across succeeded runs for a voice,  
`speed = sum(duration_seconds) / sum(word_count) * 1000` → seconds per 1k words.

**Do not mix backends blindly in one public number** without labeling: a CPU run and a GPU run are not the same workload. Prefer either (a) overall speed plus optional breakdown by `compute_backend`, or (b) default display = runs on the viewer’s current backend when enough data exists.

**Where it lives:** helper writes the run into `local.db` first (this machine). Reporting into hosted Postgres for community/catalog speed is a later wiring step (same fields).

---

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Kitchen page shows three panes: Voices, Source, and Queue (Queue column includes a top Player). | `website/e2e/kitchen.spec.ts` | Written |
| 1b | Queue column: Player plays selected Latest item via `GET /processed/{id}/audio`; Latest lists persisted succeeded runs. | `kitchen-board.tsx`; `helper/tests/test_processing_runs.py` | Written |
| 1c | Succeeded jobs leave the Queue list and appear under Latest (survives helper restart via `local.db`). | `kitchen-board.tsx`; `processing_runs` | Written |
| 2 | Voices pane lists installed-model voices only (Kokoro speakers require `kokoro-82m` installed). | `website/components/kitchen/kitchen-board.tsx` | Written |
| 3 | Choosing a voice whose model is missing prompts install (same rule as Browse Voices). | `kitchen-board.tsx` | Written |
| 4 | Source pane accepts free-text paste and can submit it for processing. | `kitchen-board.tsx`; e2e | Written |
| 4b | Source pane toggles Paste \| Source; Source mode shows From (Saved picks) and + add new chooser. | `kitchen-board.tsx`; e2e | Written |
| 4c | + add new aside offers New {Site} pick per api/scrape source and New Source. | `kitchen-add-chooser-aside.tsx` | Written |
| 4d | New site pick: helper search → save Saved pick → chapter from/to Process enqueues one job per chapter with metadata. | `saved-pick-aside.tsx`; helper `/content/*` | Written |
| 4e | Saved pick progress shows chapters done; from defaults to lastChapter+1. | `kitchen-board.tsx`; `SavedPick.lastChapter` | Written |
| 5 | Submitting text without a selected voice fails with a clear error. | `website/e2e/kitchen.spec.ts` | Written |
| 6 | Submitting text with a selected voice and installed model enqueues a job and shows it in Queue. | `helper/tests/test_jobs.py`; kitchen UI | Written |
| 7 | A running Kitchen job synthesizes real audio via the helper and writes under `audio/`. | `helper/tests/test_jobs.py` | Written |
| 8 | Queue shows job state: waiting, running, done, or failed. | kitchen UI + jobs API | Written |
| 9 | User can stop a running Kitchen job. | `helper/tests/test_jobs.py`; kitchen Stop button | Written |
| 9b | Queue jobs expose Retry (failed/cancelled) and Remove. | `kitchen-board.tsx`; helper `/jobs/{id}/retry` + `DELETE` | Written |
| 9c | Processing a chapter already in the queue prompts: Process as new, or Delete old and redo. | `kitchen-board.tsx` | Written |
| 10 | Helper hardware endpoint reports `compute_backend` (`cpu`, `cuda`, `rocm`, or `mps`), `device_name`, and the selected backend. | `helper/tests/test_hardware.py` | Written |
| 11 | Kitchen UI shows the active device before/during processing (for example “GPU · NVIDIA …” or “CPU”). | `kitchen-board.tsx`; e2e device label | Written |
| 12 | On a machine with no usable GPU, helper selects CPU and Kitchen shows CPU. | `helper/tests/test_hardware.py` | Written |
| 13 | On NVIDIA Linux/Windows with a CUDA PyTorch build, helper can select CUDA and Kitchen shows GPU (NVIDIA). | `helper/app/hardware.py` (machine-dependent) | Written |
| 14 | On AMD Linux with a ROCm PyTorch build, helper can select ROCm and Kitchen shows GPU (AMD). | `helper/app/hardware.py` (machine-dependent) | Written |
| 15 | Kitchen (or Settings) can force CPU even when a GPU is available; the next job uses CPU and the UI says so. | Force CPU button + `PUT /hardware/force-cpu` | Written |
| 16 | Helper packaging / runtime install does not assume one GPU vendor: NVIDIA and AMD users get the matching Torch runtime (or CPU-only), not a single incompatible wheel for everyone. | `helper/README.md` (document install paths; installers later) | Written |
| 17 | Failed device init falls back to CPU with a clear message instead of crashing the job. | `helper/app/jobs.py` | Written |
| 18 | A succeeded Kitchen job writes a `ProcessingRun` with `voice_id`, `model_id`, `word_count`, `duration_seconds`, `compute_backend`, and `device_name`. | `helper/tests/test_processing_runs.py`; `test_jobs.py` | Written |
| 19 | Cancelled or failed jobs store a run with non-succeeded `status` and are excluded from speed averages. | `helper/tests/test_processing_runs.py` | Written |
| 20 | Voice speed from Kitchen runs equals `sum(duration_seconds) / sum(word_count) * 1000` over succeeded runs only. | `helper/tests/test_processing_runs.py` | Written |
| 21 | Two succeeded runs on different backends both store their own `compute_backend`; averages can be filtered by backend. | `helper/tests/test_processing_runs.py` | Written |
| 22 | Language is a Kitchen session layer under one Saved pick (not a second pick per language). From + Lang sit on one row; Paste also has a Lang dropdown. | `kitchen-session.ts`; `kitchen-board.tsx` | Written |
| 23 | Voices pane multi-selects; chapter batch round-robins across selected voices so the same chapter is never assigned twice; Queue groups jobs per voice. | `kitchen-board.tsx`; `kitchen-distribute.test.ts` | Written |
| 24 | Dual language reuses the same pick on both sides with two language dropdowns; L2 voice list in Voices pane; mix collapses to one primary voice. Dual From menu only lists multi-lang sources. | `kitchen-board.tsx`; e2e | Written |
| 24b | Kitchen voice lists only show voices whose language tag matches the active language dropdown (en↔American/British English, zh↔Mandarin Chinese, …). | `kitchen-voice-language.ts`; `kitchen-board.tsx` | Written |
| 25 | Dual Source process: fetch chapter once → enqueue **two mono jobs** (L1 voice + L2 voice), treated as separate chapters / audios. Both queue rows appear immediately. Fetch failure shows Continue anyway (skip chapter) or Stop. | `kitchen-board.tsx`; `helper/app/translate.py` | Written |
| 25b | Dual “Use Google Translate” (default on) exposes Google target languages (including German); Preview shows an L2 translate preview. Process translates in Kitchen then enqueues L2 mono job (or paste L2 text when Google is off). | `kitchen-board.tsx`; `kitchen-voice-language.ts`; e2e | Written |
| 25c | Dual-reader lists Kitchen L1+L2 mono pairs (same pick+chapter) and legacy interleaved bilingual runs; pair open queues both audios. Synced two-column read-along still needs merge / legacy bilingual. | `browse-dual-reader.tsx`; `helper/app/bilingual.py` | Written |
| 25d | Dual queues: L1 `fetching` → real job; L2 `waiting_for_fetch` → `translating` → real job. Same chapter number on both; Queue groups under each voice. Dup prompt covers the L1+L2 pair. | `kitchen-board.tsx`; `website/lib/helper.ts` | Written |
| 26 | Dual language and mix voices cannot run together (enabling dual turns mix off and keeps a single primary voice). Mix voices toggle + info sit beside Dual language. | `kitchen-board.tsx`; session; e2e | Written |
| 27 | “+ add new lang” in a Kitchen lang dropdown opens the source editor for that site; language fields have Label / Code / Filter descriptions. | `source-editor-aside.tsx`; `kitchen-board.tsx` | Written |
