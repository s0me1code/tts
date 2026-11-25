# Auth tests

Each row is a behavior the app must pass under TDD. Real WorkOS, hosted Postgres, and real data. No mocks.

Sharing: approved cannot return to declined. Declined can become approved.

| # | Test | Where it lives | Status |
|---|---|---|---|
| 1 | Registering through WorkOS creates a Postgres account keyed by the WorkOS user id. | `website/db/accounts.test.ts` (`upserts an account keyed by the WorkOS user id`); `website/e2e/auth.spec.ts` (`registering via WorkOS creates a Postgres account and shows profile`) | Written |
| 2 | A logged-in user can open Profile and Account and see that account's details. | `website/e2e/auth.spec.ts` (`registering via WorkOS creates a Postgres account and shows profile`) | Written |
| 3 | After logout, Profile, Settings, Create Tier List, and Favorites are unreachable until login. Browse Voices, voice detail, Voice Collections, and Browse Tier Lists stay reachable. | `website/e2e/auth.spec.ts` (`logout makes write pages unreachable while public pages stay open`; `public reads stay reachable without a session`; `write pages without a session start AuthKit sign-in`) | Written |
| 4 | Refreshing the browser keeps the session. | `website/e2e/auth.spec.ts` (`refresh keeps the session`) | Written |
| 5 | The sharing question is asked on first login, before any community voice data is shown. | `website/e2e/auth.spec.ts` (`registering via WorkOS creates a Postgres account and shows profile` — prompt only) | Partial |
| 6 | Approving stores the choice. The user shares their data and can see other people's scores, reviews, and usage. | `website/db/accounts.test.ts` (`allows declined to become approved…`); e2e clicks approve but does not assert community visibility | Partial |
| 7 | Declining stores the choice. The user sees only their own scores, review, and usage. | `website/db/accounts.test.ts` (`allows declined to become approved…`); e2e stores declined but does not assert isolation | Partial |
| 8 | Settings can turn a declined choice into approved. | `website/e2e/auth.spec.ts` (`settings can approve declined sharing but not reverse approved`); `website/db/accounts.test.ts` | Written |
| 9 | Settings offers no way to turn an approved choice back to declined. | `website/e2e/auth.spec.ts` (`settings can approve declined sharing but not reverse approved`); `website/db/accounts.test.ts` | Written |
