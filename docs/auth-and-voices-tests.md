# Auth and Voices tests

Each item is a behavior the app must pass under TDD. Real WorkOS, hosted Postgres, and real data. No mocks.

Tier letters: **S = 6, A = 5, B = 4, C = 3, D = 2, F = 1**.

Speed is total processing seconds ÷ total words, shown as seconds per 1,000 words. A review is text, one row per user per voice. One use is one source chapter; pasted text counts as words ÷ 1000.

Sharing: approved cannot return to declined. Declined can become approved. A user always sees their own scores, review, and usage.

Public reads (no login): Browse Voices, voice detail, Voice Collections, Browse Tier Lists. Login required for writes: Profile, Settings, Create Tier List, Favorites, reviews, and the sharing choice.

---

## Auth

1. Registering through WorkOS creates a Postgres account keyed by the WorkOS user id.
2. A logged-in user can open Profile and Account and see that account's details.
3. After logout, Profile, Settings, Create Tier List, and Favorites are unreachable until login. Browse Voices, voice detail, Voice Collections, and Browse Tier Lists stay reachable.
4. Refreshing the browser keeps the session.
5. The sharing question is asked on first login, before any community voice data is shown.
6. Approving stores the choice. The user shares their data and can see other people's scores, reviews, and usage.
7. Declining stores the choice. The user sees only their own scores, review, and usage.
8. Settings can turn a declined choice into approved.
9. Settings offers no way to turn an approved choice back to declined.

## Voices

10. Browse lists every curated voice as a card with name and tags. The model and processing weight stay off the card.
11. Search matches voice names.
12. Gender, Tone, Accent, Language, and Granularity are separate filter sections. Granularity offers only word-by-word and sentence-by-sentence.
13. Speed and performance score filter as numbers.
14. Detail shows both samples, model size, and hardware requirements.
15. Average speed is total processing seconds ÷ total words across chapters, displayed as seconds per 1,000 words.
16. A logged-in user can submit one text review per voice. A second submission from the same user does not create a second row.
17. One processed source chapter adds one to that voice's usage for that source. Pasted text adds word count ÷ 1000.
18. Performance score is the average of tier numbers for that voice. S = 6, A = 5, B = 4, C = 3, D = 2, F = 1. Only approved users' placements are included.
19. An approved user sees the performance score, other people's reviews, the usage count, and the usage-by-source pie chart.
20. A declined user sees their own review, their own tier placements, and their own usage. The community score, other reviews, and the community usage chart stay hidden.
21. An anonymous visitor sees the catalog fields, samples, speed, and model requirements. Community score, reviews, and usage stay hidden.
22. Choosing a voice whose model is missing prompts an install and shows size and requirements first.
23. Voice Collections lists owner-curated groups, each containing only its assigned voices.
24. Browse Tier Lists shows public lists and hides private ones, with no login.
25. A logged-in user can create more than one tier list, place voices in S/A/B/C/D/F, and set each list private or public.
26. A private list is visible to its owner and absent from Browse Tier Lists.
27. Favorites shows only voices that user marked. Marking and unmarking updates the list, and both require login.
