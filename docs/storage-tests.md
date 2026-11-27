# Local Storage tests

Each row is a behavior Local Storage must pass under TDD. Real helper when required. No mocks for helper API tests.

**Rules locked for this slice**

- **Local inventory only** — no user-content R2 upload / `cloud|both` / visibility yet.
- Disk kinds: `audio/`, `text/`, `models/`, `voice-samples/`.
- Voice samples are a **local cache** of catalog clips; clearing them does not delete R2/Postgres keys.
- Models uninstall stays on `/local/models`; Storage only shows model byte totals in the space strip.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Four kind cards + total report bytes for audio, text, models, voice-samples. | `helper/tests/test_storage.py`; `website/e2e/storage.spec.ts` | Written |
| 2 | Latest lists local processed runs with title/meta/size (not body text); delete removes run + files. | `helper/tests/test_storage.py`; Storage UI | Written |
| 3 | Lists installed `{voice_id}-{kind}.mp3` samples; clear removes local file only. | `helper/tests/test_storage.py` | Written |
| 4 | Dashboard layout (no filter rail); helper-missing empty state. | `website/e2e/storage.spec.ts` | Written |
| 5 | Clearing a sample does not clear Postgres/R2 keys; next play can reinstall when helper connected. | `helper/tests/test_storage.py` | Written |
