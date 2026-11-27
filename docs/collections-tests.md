# Voice Collections tests

Each row is a behavior Voice Collections must pass under TDD. Real WorkOS (for e2e), hosted Postgres, and real catalog data. No mocks.

**Rules locked for this slice**

- Every account gets a **Favorites** collection on upsert (`accounts.favoritesCollectionId`).
- Favorites cannot be renamed or deleted; visibility can still change.
- Collections default to **private**; **public** ones appear on the shared browse list.
- Guests can read the collections index and public collection detail; private detail is owner-only.
- Browse Voices can add/remove a voice from the signed-in user’s collections (Favorites first).
- Browse Voices supports multi-select checkboxes, **Select all** (current filters only), and bulk-add into any owned collection.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Upserting an account seeds a Favorites collection and pins it first in “mine”. | `website/db/collections.test.ts` (`seeds Favorites on account upsert and protects it`); `website/db/accounts.test.ts` | Written |
| 2 | Favorites cannot be renamed or deleted. | `website/db/collections.test.ts` (`seeds Favorites on account upsert and protects it`) | Written |
| 3 | Creating a collection defaults to private; membership add/remove updates voice count. | `website/db/collections.test.ts` (`creates custom collections and manages membership`) | Written |
| 4 | Private collection detail is hidden from other accounts and guests; public detail is readable. | `website/db/collections.test.ts` (`hides private collections from other viewers`) | Written |
| 5 | Public collections appear in the public list for other accounts; the owner’s own public lists are excluded from that “others” list. | `website/db/collections.test.ts` (`lists public collections for other viewers`) | Written |
| 6 | Guests can open Voice Collections without a session. | `website/e2e/collections.spec.ts` (`guest can open Voice Collections`); also `website/e2e/auth.spec.ts` | Written |
| 7 | A signed-in user sees Favorites on Voice Collections and can create a custom collection. | `website/e2e/collections.spec.ts` (`signed-in user sees Favorites and can create a collection`) | Written |
| 8 | Collection detail keeps Voice Collections active in the nav and shows Voices → Voice Collections → {name} in the breadcrumb. | `website/e2e/collections.spec.ts` (`collection detail keeps nav and breadcrumb`) | Written |
| 9 | `/voices/favorites` redirects to the account’s Favorites collection. | `website/e2e/collections.spec.ts` (`favorites route redirects to the Favorites collection`) | Written |
| 10 | From Browse Voices, a signed-in user can add a voice to Favorites (default collection) and see it on that collection’s detail page. | `website/e2e/collections.spec.ts` (`browse voices can add a voice to a collection`) | Written |
| 11 | From Browse Voices, a signed-in user can check multiple voices and add them to a chosen collection in one action. | `website/e2e/collections.spec.ts` (`browse voices can multi-select and add to a collection`); `website/db/collections.test.ts` (`adds multiple voices to a collection in one call`) | Written |
| 12 | Select all checks only voices matching the active filters; Deselect all clears the selection. | `website/e2e/collections.spec.ts` (`browse voices can multi-select and add to a collection`) | Written |
