# TTS Project: Full Brief (Handoff Document)

**Purpose of this document:** it holds everything decided so far in the brainstorming sessions, so a new chat can continue from the same understanding. Read it fully before answering anything about the project.

**Where we are:** feature inventory and the Auth/Voices rules are decided (sections 2, 3, and 6). Local helper records use a SQLite file in the helper data directory (section 3). Current work is the Phase 0 connection smokes in section 9. Auth screens start after those smokes pass.

**Working notes for the assistant**
- The owner dictates messages by voice, so some words may be transcription errors. Interpret by context, and confirm when something is unclear.
- Ask at most one question at a time.
- Do not add features the owner has put out of scope (section 8).

---

## 1. What the project is

A text-to-speech platform built from two parts that work together:

1. **The website.** The only interface the user sees. It is where users browse voices, manage what they have processed, and play it back. It has its own domain.
2. **The local helper.** A small app installed on the user's computer. It fetches content from websites, runs the TTS models on the user's GPU, and stores files locally. It has no interface of its own, apart from a tray icon.

The website controls the helper. Users can also keep their content in the cloud, either privately (available from any device, including a phone) or shared with other users.

**Ground rules for this cycle**
- Voices are mostly **owner-curated**. Users may create **Chatterbox clones** (reference clip + one sample) on the Clone page, with private/public visibility. Other engines stay curated-only.
- Each voice is tied to exactly one model; many voices may share that model. The user does **not** install a model up front. When they pick a voice whose model is missing, the site prompts them to install it. Installing a shared model (for example Kokoro-82M) unlocks every voice that points at it.
- Content comes from **supported source websites**. For now the user pastes URLs. A browser extension comes in a later cycle.

---

## 2. The website

### 2.1 Sidebar

| Group | Pages |
|---|---|
| **Voices** | Browse Voices, Voice Collections, Browse Tier Lists, Create Tier List, Favorites |
| **Processed** | All, Playlists, Sources |
| **Local** | Queue, Models, Storage |
| **Account** | Profile and Account, Settings |

The owner confirmed all four groups, including the separate **Local** group that holds Queue, Models, and Storage.

### 2.2 Main page

Confirmed contents: helper status (connected, not running, or not installed, with the matching prompt), the latest processed items, and a quick way to paste a URL.

### 2.3 Group: Voices

**Browse Voices**
- All voices shown as cards.
- Each card shows the voice's **name**, **tags**, and **linked model**. It does **not** show processing weight.
- Search and filter by tags (each tag group is a filter section), and by speed and performance score.
- Clicking a card opens the detail view.

**Voice detail view**
- Average speed.
- **Performance score:** the average of the voice's scores across users' tier lists.
- **Reviews:** users can review a voice, and the reviews are shown here.
- **Usage count:** how many times the voice has been used.
- **Usage by source:** a **pie chart** showing how the usage splits across sources (for example, used for "source 1" X times and for "source 2" Y times).
- **Estimated processing time on the user's own machine** (see the helper's benchmarking in section 4).
- The community data above (performance score, reviews, usage count, and usage chart) is only visible to users who have opted in to share their own data (see section 3).
- Audio samples on voice detail: a **processed sample** (the voice reading a fixed sample phrase) when seeded, and an **original sample** only when that model/voice has one. Some engines (for example Kokoro) have no original; the UI hides that row.
- Sample bytes are curated in R2 (Postgres stores object keys). With the local helper connected, playback prefers files under helper `voice-samples/{voice_id}-{kind}.mp3`, installing from the site stream URL on miss. Without the helper, the site streams from R2.
- Model details (size and hardware requirements). These appear in the detail view only.
- If the model is not installed, picking the voice prompts the user to install it, showing size and requirements first.

**Voice Collections**
- Curated groups of voices, for example "lightweight voices" or "best for audiobooks".

**Browse Tier Lists**
- View tier lists that other users have shared publicly.

**Create Tier List**
- Users can create **multiple** tier lists.
- Voices are ranked into tiers (S, A, B, and so on).
- Each tier list can be kept private or shared publicly.
- A voice's placement in tier lists feeds its performance score.

**Favorites**
- Voices the user has marked as favorites. (Content favorites were mentioned in passing, but the owner only confirmed favorites in the Voices group.)

### 2.4 Voice data model

- **Numeric attributes** on the voice: **speed** and **performance score**. They are numbers, so they are **not** tags.
- **Performance score** is the average of the voice's tier numbers. It is calculated, not set by hand. Only placements from users who approved community sharing are included.
- Tier letters map to numbers: **S = 6, A = 5, B = 4, C = 3, D = 2, F = 1**.
- **Reviews** are text, one row per user per voice. A second submission from the same user does not create a second row. Moderation is still open.
- **Usage** is recorded per voice and per source, which feeds the pie chart. One use is one source chapter. Pasted text with no source chapter counts as word count ÷ 1000.
- **Tag groups** are categories: Gender, Tone, Accent, Language, and Granularity.
- **Tags** are the values inside a group (for example, Male and Female in Gender).
- **Granularity** has two tags: *word-by-word* and *sentence-by-sentence*.
- A voice can have any number of tags across groups. Its model is a separate field, not a tag.
- Processing weight was **removed** as a field. Only speed is used to describe how fast or heavy a voice is.

```
TagGroup:  id, name
Tag:       id, group_id, name
Voice:     id, name, speed, performance_score (calculated),
           original_sample_key (nullable R2 key),
           processed_sample_key (nullable R2 key until seeded),
           model_id
VoiceTag:  voice_id, tag_id
TierList:  id, user_id, name, visibility (private or public)
TierEntry: tier_list_id, voice_id, tier
Review:    id, voice_id, user_id, text
VoiceUsage: voice_id, source_id, count
```

Sample audio lives in Cloudflare R2 (`tts-audio`). Postgres stores object keys. Browse Voices streams them through the website (private bucket). Processed samples use one shared phrase for every curated voice of an engine; originals are optional per voice.

**Speed** is calculated, not typed in. It is the total processing seconds divided by the total words, shown as seconds per 1,000 words (for example, "5 sec per 1k words").

### 2.5 Group: Processed

**All**
- Everything the user has processed, latest first.

**Playlists**
- Users group processed items into playlists.
- Listening uses the same reading player as All (no separate Play tab).

**Listening (Reader)**
- Plays processed audio from a 33% aside (or the item detail page).
- Speed control and foldable chrome.
- Shows the chapter text and highlights **word by word** or **sentence by sentence** from timestamps stored when audio is generated.
- Click a word/sentence to seek. Old runs without a timeline still play with plain text.

**Sources**
- The list of supported websites that content can be fetched from, in the same spirit as Mihon (Tachiyomi) sources.
- The user pastes one or several chapter URLs. The site matches each URL to its source and fetches the chapter text.
- Unsupported URLs get a clear message.
- Each source shows a status (working or broken), since sites change their layout and sources will need ongoing updates.
- Each source should be a separate, updatable piece, so one can be fixed without touching the rest.
- Later, the browser extension will let users pick chapters on a novel site and send them for processing. It will use the same sources.

### 2.6 Group: Local

**Queue**
- What is running now, what is waiting, and progress.
- Pause, resume, and stop.

**Models**
- Installed models and the disk space each uses.
- Install and uninstall.
- A natural place to show helper and hardware status (GPU, VRAM, free disk space).

**Storage**
- Local inventory of this computer’s helper disk: processed audio/text, model totals, and cached voice samples under `voice-samples/`.
- Shows space used per kind; delete local processed runs; clear local voice-sample files (catalog/R2 keys stay; play can reinstall).
- Moving user processed items between local and cloud (location / visibility) is planned later — not in the current local-inventory slice.

### 2.7 Group: Account

- **Profile and Account:** registration, login, account details. The account row is keyed by the WorkOS user id.
- **Settings:** helper connection settings, the community data-sharing choice, and general preferences.
- **Who must be logged in.** Browse Voices, voice detail, Voice Collections, and Browse Tier Lists are public reads. Profile, Settings, Create Tier List, Favorites, reviews, and the sharing choice require login.

---

## 3. Storage and sharing model

Every processed item has two independent settings.

| Setting | Options |
|---|---|
| **Where it lives** | Local only, cloud, or both |
| **Who can access it** (if in the cloud) | Private or shared |

- Private cloud items belong to the user's account, so they are reachable from any device they log into, including a phone.
- Shared items can be seen by other users.
- Items can move between states: upload to the cloud, remove the local copy, change visibility.
- Audio should be compressed before upload to control cloud storage cost.

### Where each kind of data is saved

Users do not install Postgres. The product database is hosted, and only the website talks to it. The helper writes this computer's data into its own folder.

| Store | What it holds |
|---|---|
| **Hosted Postgres** | Records that must exist when this computer is off: accounts, the sharing choice, the voice catalog, tags, collections, tier lists, reviews, usage counts, and the processed-item row (source, voice, word count, processing seconds, location, visibility, cloud object key). |
| **Helper disk** | This computer only. Chapter text, audio, and timestamps under `text/` and `audio/`. Model weights under `models/`. Curated voice sample cache under `voice-samples/` as `{voice_id}-{kind}.mp3` (install-on-miss from the website stream; website falls back to R2 when the helper is off). Machine records in one SQLite file, `local.db`: the queue, the installed-model list, this machine's speed benchmark, and the paths of local chapters. The website never writes this folder. A phone cannot see it. |
| **Cloudflare R2** | The cloud copy of compressed audio, and the text a phone needs, only when the item lives in the cloud or in both places. The hosted Postgres row stores the object key. |
| **WorkOS** | Identity only. Hosted Postgres stores `workos_user_id`. App data does not live in WorkOS. |

The helper data directory is `$XDG_DATA_HOME/tts-helper`, or `~/.local/share/tts-helper` when `XDG_DATA_HOME` is unset. `TTS_HELPER_DATA_DIR` overrides the whole path. `local.db` sits in that directory beside `text/`, `audio/`, and `models/`. SQLite ships with Python, so the helper opens a file. There is no database server on the user's machine.

The hosted database is Aiven: user `avnadmin`, host `pg-2e2965b1-tts-db.f.aivencloud.com`, port `10501`, database `defaultdb`, `sslmode=require`. The password stays in the gitignored `.env` as `DATABASE_URL`. A local Docker database was only an earlier stand-in and is not this database.

### Community data sharing (opt-in)

- The question is asked on first login, before any community voice data is shown.
- **Approved:** the user shares their own tier scores, reviews, and usage, and can see other people's. This choice cannot be switched back to declined.
- **Declined:** the user does not share, and does not see other people's scores, reviews, or usage. They still see their own. Declined can later be switched to approved in Settings.
- It is a two-way exchange. Seeing community data requires sharing your own.

---

## 4. The local helper

### What it is
A background app with no window, only a tray icon showing that it is running (and a way to quit). All real interaction happens on the website. The tray icon was chosen over a pure headless service because it is easier to install and debug, and users can see it is alive.

### Responsibilities
- **Connection and pairing** with the website (section 5).
- **Hardware detection:** GPU, VRAM, free disk space, and whether a given voice can run on this machine.
- **Benchmarking:** measures the user's machine so each voice can show an estimated processing time for that user, instead of only a generic number.
- **Model management:** download, install, and remove models, with progress.
- **Content fetching:** fetch chapter text from supported sources.
- **Processing:** run TTS on the GPU through a job queue with run, pause, stop, and progress.
- **Local storage:** save chapter text, audio, models, and `local.db` under the helper data directory in section 3. The helper is the only writer.
- **Auto-update.**

### Why the helper fetches content
Browsers block cross-site fetching, so the website cannot scrape pages itself. Having the helper do it also uses the user's own connection instead of the owner's server, which avoids IP blocking and keeps the server out of the scraping business.

### Technical notes
- Helper is a **Python FastAPI** service with **PyTorch** for TTS, plus a tray icon (no main window).
- The installer should stay small and download the heavy parts (runtime, CUDA libraries, models) on demand.
- First release targets **Windows, Mac, and Linux** (CUDA on Windows/Linux; Apple Silicon path on Mac).

### Typical flow
1. The user opens the website, and it connects to the helper.
2. The user picks a voice, and installs its model if needed.
3. The user pastes chapter URLs, and the helper fetches the text.
4. The helper processes the chapters, and progress shows in the Queue.
5. The result is saved locally, and the user can optionally upload it as private or shared.

---

## 5. How the website connects to the helper

This was confirmed as possible and is a well-established pattern.

1. **Detection:** the website calls a health endpoint on the local machine (for example `http://127.0.0.1:PORT/health`). If it answers, the helper is running.
2. **Not running:** the installer registers a custom link (for example `yourapp://start`). The website can open it, and the browser asks the user to allow it. The helper should also start at login, so this is rarely needed.
3. **Not installed:** the website shows a download step.
4. **Pairing and security:** the first time, the user approves the connection (one click or a short code), and the helper issues a token. The helper accepts requests only from the owner's domain. Without this, any website could control the user's helper.

**Known caveats**
- Chrome, Edge, and Firefox allow an HTTPS site to talk to localhost. Safari has historically blocked it, so it may need a fallback.
- Newer Chrome versions ask for a permission the first time a site accesses local network resources.
- A phone cannot run the helper. On mobile, the website works only with the cloud library. Controlling the helper from other devices would need the helper to connect outward to the owner's server. That is a later feature.

---

## 6. Technical decisions so far

### Product decisions

| Topic | Decision |
|---|---|
| Voices | Curated catalog + user Chatterbox clones (private/public); no other user uploads |
| Models | Each voice points at one model; many voices may share a model. Installed on demand. First engine: Kokoro-82M |
| Speed | Calculated: total processing seconds ÷ total words, shown as seconds per 1,000 words. Not a hand-set field |
| Voice traits | Tag groups and tags (Granularity is a tag group) |
| Content fetching | Done by the local helper |
| Helper delivery | Background app with a tray icon, no interface |
| Interface | Entirely on the website |
| Sources | Supported websites, URL paste for now, extension later |
| Storage | Two independent settings: location and visibility |
| Performance score | Average of tier numbers (S=6, A=5, B=4, C=3, D=2, F=1), from approved users only |
| Voice reputation | Reviews, usage count, and a pie chart of usage by source |
| Time estimates | Personalized, based on a benchmark of the user's machine |
| Tier lists | Multiple per user, private or public |
| Player | Chapter navigation, speed control, and resume |
| Community data | Opt-in and two-way. Approved is permanent. Declined can become approved. Own scores, review, and usage stay visible either way |
| Who must log in | Public reads: Browse Voices, voice detail, Voice Collections, Browse Tier Lists. Login for writes: account, settings, tier lists, favorites, reviews, sharing choice |
| Reviews | Text only, one per user per voice |
| Usage | One source chapter, or words ÷ 1000 for pasted text |

### Tech stack

| Layer | Choice |
|---|---|
| Website | Next.js (App Router) + Tailwind + shadcn, pnpm |
| Auth | WorkOS |
| Database | Hosted Postgres. Users do not install it |
| Local helper index | SQLite file `local.db` in the helper data directory |
| Cloud audio / objects | Cloudflare R2 bucket `tts-audio` |
| Local helper | Python FastAPI + tray + PyTorch |
| Helper platforms | Windows, Mac, and Linux from v1 |
| Helper packaging | Small installer; CUDA/runtime/models downloaded on demand |
| Testing | TDD with real data and real calls (no mocks). Phase 0 smokes are listed in section 9 |

---

## 7. Open items

- **Review moderation.** Reviews are text, one per user per voice. What happens to abusive text is still open.
- **Reporting local-only usage.** One use is one chapter (or words ÷ 1000 for pasted text). How the helper reports that to Postgres when the audio stays on the machine is still open.
- **Copyright and takedown.** Sharing audio of novels publicly is the biggest legal risk. Rules are needed for what can be shared and how reports are handled.
- **Model and voice licenses.** Commercial use and redistribution terms still apply even without cloning.
- **Cloud storage limits** and compression settings.
- **Which source websites** to support first.
- **Later phases** after setup smokes (full feature delivery order). Auth is the first feature slice after section 9 passes.

---

## 8. Out of scope for this cycle

- Cloning with engines other than Chatterbox
- The browser extension
- Remote control of the helper from other devices
- Voice preview comparisons
- Text cleanup rules
- Pronunciation dictionary
- Export options (MP3 and audiobook files). **Exception:** playlist → YouTube caption video (helper ffmpeg render + upload) is in scope.
- Notifications
- Multiple character voices per book (casting different speakers inside one chapter). Kitchen **mix voices** (round-robin chapters across queues) and **dual-language sources** are in scope; they are not character casting.
- Auto-fetching new chapters

---

## 9. Phase 0 smoke tests

These are real connections. A pass is a live call, not a stub. Feature work waits until the blocked rows below are either passing or explicitly skipped.

| Check | Pass means | Status |
|---|---|---|
| Helper ↔ website | `GET /health` returns `status`, `channel`, and `version`. A `dev` channel is not "connected" on a production site. | Passed. Live `/health` returned `dev` `0.1.0`. The site treats that as connected in development and as not connected in production. |
| Postgres | Connect to hosted database `defaultdb` and run `SELECT current_database()`. | Passed. Live Aiven call returned `defaultdb`. Script is `scripts/smoke-postgres.sh`. |
| WorkOS | The API key can call the User Management API, and the client id has an issuer document. | Passed. User list returned, and the client issuer document returned HTTP 200. The key is not stored in the repo. |
| Local files | The helper writes a file under its data directory and reads the same bytes back. | Passed. `helper/tests/test_local_store.py`. |
| R2 | Put, get, and delete one small object in bucket `tts-audio`. | Passed. Bucket created. Put, get, and delete of `smoke/probe.txt` succeeded. Script is `scripts/smoke-r2.sh`. |
| Extension | A comment in the repo that the extension is later. No install and no request. | Placeholder is `extension/README.md`. |
