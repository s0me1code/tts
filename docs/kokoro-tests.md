# Kokoro tests

Each row is a behavior this slice must pass under TDD. Real hosted Postgres, real helper disk, and real Kokoro calls. No mocks.

**Rule:** each voice points at exactly one model; many voices may share that model. All Kokoro speakers use `kokoro-82m`. Installing that model once unlocks every Kokoro voice. The site prompts install only when that model is missing locally.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | The catalog has one model row `kokoro-82m` with size and hardware requirements. | `website/db/voices.test.ts` | Written |
| 2 | Every official Kokoro speaker is a voice row with `model_id = kokoro-82m` and a non-empty `engine_voice_id` (for example `af_heart`). | `website/db/voices.test.ts` | Written |
| 3 | Browse Voices lists those curated voices as cards with name, tags, and the linked model. | `website/db/voices.test.ts`; `website/e2e/kokoro.spec.ts` | Written |
| 4 | Voice detail (or the install prompt path) exposes the linked model's size and hardware requirements. | `website/db/voices.test.ts`; `website/e2e/kokoro.spec.ts` | Written |
| 5 | Before install, the helper reports `kokoro-82m` as not installed. | `helper/tests/test_kokoro_models.py` | Written |
| 6 | Installing `kokoro-82m` downloads weights into the helper `models/` directory and records the install in `local.db`. | `helper/tests/test_kokoro_models.py` | Written |
| 7 | A second install of `kokoro-82m` is idempotent (still installed, no failure). | `helper/tests/test_kokoro_models.py` | Written |
| 8 | Uninstalling `kokoro-82m` removes the files and the `local.db` registry row. | `helper/tests/test_kokoro_models.py` | Written |
| 9 | After install, synthesizing with a known `engine_voice_id` (for example `af_heart`) writes real audio under the helper `audio/` directory. | `helper/tests/test_kokoro_models.py` | Written |
| 10 | Synthesizing with an unknown `engine_voice_id` fails with a clear error. | `helper/tests/test_kokoro_models.py` | Written |
| 11 | Synthesizing when `kokoro-82m` is not installed fails with an installable / missing-model error, not a generic crash. | `helper/tests/test_kokoro_models.py` | Written |
| 12 | Choosing any Kokoro voice while the model is missing prompts install and shows size and requirements first. | `website/e2e/kokoro.spec.ts` | Written |
| 13 | After `kokoro-82m` is installed, any Kokoro voice can be used without a separate per-voice install. | `helper/tests/test_kokoro_models.py` (shared model install) | Written |
| 14 | Voice rows allow null `original_sample_key`; Kokoro has no original. | `website/db/voices.test.ts` | Written |
| 15 | Owner seed sets `processed_sample_key` (R2 key) for every Kokoro speaker after synth + upload; phrase matches voice language prefix. | `scripts/seed-kokoro-samples.py`; `website/db/voices.test.ts` | Written |
| 16 | Sample stream route returns audio for `kind=processed` when keyed; 404 for missing original. | `website/app/api/voices/[voiceId]/sample/route.ts`; `website/e2e/kokoro.spec.ts` | Written |
| 17 | Voice detail shows Processed player only for Kokoro (no Original row). | `website/e2e/kokoro.spec.ts` | Written |
| 18 | Browse Voices prefetches processed samples for visible cards with concurrency capped at 3. | `website/lib/sample-prefetch.test.ts` | Written |
| 19 | Helper stores samples as `voice-samples/{voice_id}-{kind}.mp3`; install from site URL is idempotent; GET serves local file. | `helper/tests/test_voice_samples.py` | Written |
| 20 | With helper connected, Browse Voices installs then plays local sample; without helper, uses site stream. | `website/lib/voice-sample.test.ts`; `website/components/browse/browse-voices.tsx` | Written |
