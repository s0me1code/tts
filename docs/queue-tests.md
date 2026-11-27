# Local Queue tests

Each row is a behavior Local Queue must pass under TDD. Real helper when required. No mocks for helper API tests.

**Rules locked for this slice**

- Control surface: toolbar + Now + Waiting + Recent failures (not a card browse).
- **Pause / Resume are global**; **Stop is per job**.
- Succeeded jobs leave Queue (Processed / Kitchen Latest own them).
- Kitchen shares the same job APIs; Local Queue is the full view.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Page shows Now / Waiting / Recent; helper-missing state. | `website/e2e/queue.spec.ts` | Written |
| 2 | Pause stops taking the next waiting job; a running job may finish. | `helper/tests/test_jobs.py` | Written |
| 3 | Resume continues waiting jobs. | `helper/tests/test_jobs.py` | Written |
| 4 | Stop cancels a waiting or running job. | `helper/tests/test_jobs.py` | Written |
| 5 | `GET /jobs` includes `paused` plus job statuses; Kitchen and Local Queue both see it. | `helper/tests/test_jobs.py`; Kitchen UI | Written |
| 6 | Waiting jobs survive helper restart via `local.db`. | `helper/tests/test_jobs.py` | Written |
