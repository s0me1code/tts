# Tier Lists tests

Each row is a behavior Tier Lists must pass under TDD. Real WorkOS (for e2e), hosted Postgres, and real catalog data. No mocks.

**Rules locked for this slice**

- Users can create **multiple** tier lists; visibility defaults to **private**.
- Tiers are **S, A, B, C, D, F**, plus **unranked** (editor staging only).
- Guests can read Browse Tier Lists and **public** detail; private detail is owner-only.
- There is **no Create Tier List nav tab**. New lists open at `/voices/tier-lists/new` (from Browse), which keeps **Browse Tier Lists** active.
- Unsaved create uses breadcrumb page **new**; after save, detail uses the saved **name**.
- Create (`/voices/tier-lists/new`) requires sign-in and answering the community-sharing prompt (pending blocks the editor).

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Creating a tier list stores named placements across tiers; updating can change visibility and board. | `website/db/tier-lists.test.ts` (`creates and updates a tier list board`) | Written |
| 2 | Private tier list detail is hidden from other accounts and guests; public detail is readable. | `website/db/tier-lists.test.ts` (`hides private tier lists from other viewers`) | Written |
| 3 | Public tier lists appear in the public list for other accounts; the owner’s own public lists are excluded from that “others” list. | `website/db/tier-lists.test.ts` (`lists public tier lists for other viewers`) | Written |
| 4 | Board helpers move/remove voices and resolve drag drops (including unrank back to the bank). | `website/lib/tier-list.test.ts` | Written |
| 5 | Guests can open Browse Tier Lists without a session. | `website/e2e/tier-lists.spec.ts` (`guest can open Browse Tier Lists`); also `website/e2e/auth.spec.ts` | Written |
| 6 | `/voices/tier-lists/new` without a session starts AuthKit sign-in. | `website/e2e/tier-lists.spec.ts` (`create page without a session starts sign-in`); also `website/e2e/auth.spec.ts` | Written |
| 7 | After declining sharing, a signed-in user can open new, save a list, and land on its detail page. | `website/e2e/tier-lists.spec.ts` (`signed-in user can create a tier list`) | Written |
| 8 | Unsaved `/voices/tier-lists/new` keeps Browse Tier Lists active and breadcrumb page is `new`; saved detail uses the list name. | `website/e2e/tier-lists.spec.ts` (`new page breadcrumb is new until save`; `tier list detail keeps nav and breadcrumb`) | Written |
