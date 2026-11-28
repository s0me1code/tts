# Processed All + Playlists tests

Each row is a behavior Processed must pass under TDD. Real helper when required. No mocks for helper API tests.

**Rules locked for this slice**

- Default group-by on All is **Source** (folded sections).
- Titles use `source · ch N` when sourced; free text falls back to voice name.
- Listening is the **33% Reader** aside (and detail page). **No Play tab.**
- Playlists live in helper SQLite (machine-local).
- New jobs write a timeline; old runs play without highlight.
- **Dual-reader** lists Kitchen L1+L2 mono pairs (same pick + chapter), not interleaved bilingual runs.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Timeline JSON shape and sentence split. | `helper/tests/test_timeline.py` | Written |
| 2 | Timeline file is readable and deleted with the run. | `helper/tests/test_timeline.py` | Written |
| 3 | Playlist create / add / reorder / remove / delete. | `helper/tests/test_playlists.py` | Written |
| 4 | Playlist HTTP endpoints succeed. | `helper/tests/test_playlists.py` | Written |
| 5 | `locate` / `splitPart` / `parseTimeline` / `marksByPart` on the website. | `website/lib/timeline.test.ts` | Written |
| 6 | Nav has All + Dual-reader + Playlists + Sources and no Play. | `website/e2e/processed.spec.ts` | Written |
| 6b | Dual-reader page lists Kitchen L1+L2 mono pairs. | `website/lib/dual-reader-entries.ts`; e2e | Written |
| 7 | All defaults group-by to Source. | `website/e2e/processed.spec.ts` | Written |
| 8 | Playlists shows create card. | `website/e2e/processed.spec.ts` | Written |
