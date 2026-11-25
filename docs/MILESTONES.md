# Milestones — Recall

Living tracker. Updated after every meaningful commit.  
Status key: ✅ Done · 🔄 In Progress · ⏳ Pending · ❌ Blocked  
Owner key: **A** = Anton · **M** = Megh

---

## Work split overview

Two parallel workstreams. Each person owns one surface end-to-end — frontend + backend for that surface.

| Workstream | Owner | Covers |
|---|---|---|
| **Telegram workstream** | **Anton** | Mini App UI · Backend people/folder routes · Telegram Bot · Contact sync · Claude role classification |
| **G2 workstream** | **Megh** | G2 Even Hub app · IMU + zone detection · Card rendering · Voice pipeline · Groq STT · Claude entity extraction |
| **Shared** | **Both** | M0 foundation · M4 integration · M5 polish · M6 demo |

**Why this split is fair:**
- Anton: 1 frontend (Mini App) + 4 backend routes + 1 bot + 1 AI call
- Megh: 1 frontend (G2 app) + 2 backend routes + IMU SDK + 2 AI integrations (Whisper + Claude)
- Both surfaces have equal demo weight — neither is more important

**Parallel start:** Workstreams are independent from M1. No blocking between them.  
**Sync point:** M4 — golden path test: G2 capture → Megh's voice backend → DB → Anton's Telegram Mini App shows new card.

---

## M0 — Foundation
> Everything that must exist before product code starts.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Repo + all docs pushed (PRD, TRD, BRD, Milestones) | A | ✅ | `ad31a0c` |
| Backend + Telegram app scaffolded, Supabase schema deployed | A | ✅ | `c2bb5c6` |
| `SUPABASE_SERVICE_KEY` → `backend/.env` (Supabase dashboard → Settings → API) | M | ⏳ | — |
| `TELEGRAM_BOT_TOKEN` → `backend/.env` (register via @BotFather) | A | ⏳ | — |
| `ANTHROPIC_API_KEY` → `backend/.env` | M | ⏳ | — |
| `GROQ_API_KEY` → `backend/.env` | M | ⏳ | — |
| Even Hub simulator installed (`npm i -g @evenrealities/evenhub-simulator`) | M | ⏳ | — |
| `cd backend && npm run dev` → health endpoint returns 200 | M | ⏳ | — |

**Go/No-Go:** `GET /api/health` → 200. Mini App blank page loads in Telegram without crash.

---

## M1 — Telegram Mini App: Static *(Anton)*
> Full visual UI on mock data. Design locked. No real API calls yet.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Shared TypeScript types (`Person`, `Folder`, `Memory`) | A | ✅ | `pending` |
| API client `src/lib/api.ts` with mock data fallback | A | ✅ | `pending` |
| Role badge color system (Builder · Trader · Creator · Investor · Protocol · Other) | A | ✅ | `pending` |
| `PlayerCard` component (name, badge, level, topics, memory snippet) | A | ✅ | `pending` |
| `FolderCard` component (name, date range, people count, stacked avatars) | A | ✅ | `pending` |
| Home — 2-col folder grid | A | ✅ | `pending` |
| Folder view — 2–3 col card grid + role filter chips | A | ✅ | `pending` |
| Card detail — bottom sheet (full profile, stats, memories timeline) | A | ✅ | `pending` |
| Folder rename (inline input in folder header) | A | ✅ | `pending` |
| Merge selection UI (long press → multi-select → Merge button) | A | ✅ | `pending` |
| Merge flow (confirm → name → merge with loading state) | A | ✅ | `pending` |
| Telegram haptics on all tap interactions | A | ✅ | `pending` |
| Dark theme wired to Telegram CSS variables | A | ✅ | `pending` |
| All routes navigable (Home → Folder → Card detail) | A | ✅ | `pending` |
| Build passes clean (tsc + vite) | A | ✅ | `pending` |

**Go/No-Go:** Full UI navigable with mock data. Merge animation plays. Looks finished on a phone screen.

---

## M2 — Backend + Bot *(split by workstream)*

### Anton — Telegram backend
> People + folder routes. Telegram Bot. Contact sync. Role classification.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Telegram `initData` HMAC auth middleware | A | ⏳ | — |
| `POST /api/auth/telegram` | A | ⏳ | — |
| `GET /api/people` + `GET /api/people/:id` | A | ⏳ | — |
| `POST /api/people` + `PATCH /api/people/:id` | A | ⏳ | — |
| `GET /api/folders` + `POST /api/folders` + `PATCH /api/folders/:id` | A | ⏳ | — |
| `POST /api/folders/merge` (unified profile logic on overlap) | A | ⏳ | — |
| Telegram Bot `/start` → Mini App launch button | A | ⏳ | — |
| `POST /api/telegram/sync` — fetch mutual contacts, store people in DB | A | ⏳ | — |
| Claude role + topic classification (runs during contact sync) | A | ⏳ | — |
| Today's folder auto-created on first sync | A | ⏳ | — |

### Megh — G2 + voice backend
> G2 app scaffold. IMU. Card rendering. Groq STT. Claude entity extraction.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| G2 Even Hub app scaffold (`app.json`, `index.html`, `main.js`) | M | ✅ | `cd5a482` |
| IMU control wired (`imuControl`, gyro event listener) | M | ✅ | `cd5a482` |
| Yaw accumulation + 6-zone detection (60°/zone, ±10° dead zone) | M | ✅ | `cd5a482` |
| Calibration on double-tap (sets 0° baseline) | M | ✅ | `cd5a482` |
| Zone → person mapping fetched from backend on app load | M | ✅ | `cd5a482` |
| Card surfaces on zone change, dismisses on exit | M | ✅ | `cd5a482` |
| `renderCard(person)` — G2-formatted HTML from person object | M | ✅ | `cd5a482` |
| Idle state (zone count + directional arrows) | M | ✅ | `cd5a482` |
| Building state (`● SCANNING... / snippets / tap to save`) | M | ✅ | `cd5a482` |
| `POST /api/voice/chunk` — receives PCM, runs Groq Whisper | M | ✅ | `cd5a482` |
| `POST /api/voice/finalize` — LLaMA entity extraction → upsert person | M | ✅ | `cd5a482` |
| `GET/POST /api/zones` — zone assignment CRUD | M | ✅ | `cd5a482` |

**Go/No-Go (Anton):** Contact sync creates real player cards with AI-generated roles. Folder merge unifies profiles.  
**Go/No-Go (Megh):** IMU zone switching works in Even Hub simulator. `POST /api/voice/chunk` returns live entity snippet.

---

## M3 — Telegram Mini App: Live *(Anton)*
> Swap mock data for real API. Full Telegram surface working end-to-end.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| `initData` sent with every API request (auth wired) | A | ⏳ | — |
| Home loads real folders from `GET /api/folders` | A | ⏳ | — |
| Folder view loads real people from backend | A | ⏳ | — |
| Card detail shows real memories + Telegram history | A | ⏳ | — |
| Rename + merge persist to DB and reflect instantly in UI | A | ⏳ | — |
| `Set direction` button on card → calls `POST /api/zones` | A | ⏳ | — |

**Go/No-Go:** Open Mini App with real Telegram account → see real contacts as player cards with AI badges.

---

## M4 — Integration + Voice *(both — sync point)*
> Golden path working. G2 capture → Telegram card within 10 seconds.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Temple tap → mic open on G2 (`audioControl` wired) | M | ⏳ | — |
| PCM audio streamed to backend in 2s chunks | M | ⏳ | — |
| Live entity snippets displayed in G2 Building card | M | ⏳ | — |
| Nod gesture → saves person + memory → assigned to zone | M | ⏳ | — |
| New person appears in today's Telegram folder (≤10s) | A+M | ⏳ | — |
| **Golden path test: G2 capture → Telegram card** | A+M | ⏳ | — |

**Golden path:**
> G2 → face empty zone → simulate voice ("Hi I'm Ryan from LayerZero") → snippets build live → nod  
> Telegram → open app → today's folder → Ryan's card: Protocol · LayerZero · v3

**Go/No-Go:** Golden path works without manual intervention.

---

## M5 — Polish *(both)*

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Loading skeletons (folder grid, card grid) | A | ✅ | `cd5a482` |
| Empty + error states throughout Mini App | A | ✅ | `cd5a482` |
| G2 card truncation for long names/topics | M | ✅ | `cd5a482` |
| Search bar in Telegram Mini App (home + folder) | A | ✅ | `cd5a482` |
| Seed data (4 people, 2 folders, 3 zones) | M | ✅ | `cd5a482` |
| README with setup + run instructions | A | ✅ | latest |
| People tab with zone indicators + spatial radar | A | ✅ | latest |
| Stats strip on Home (people met + role breakdown) | A | ✅ | latest |
| Bottom tab navigation (Memories / People) | A | ✅ | latest |
| G2 improved idle (zone count + directional arrows) | A | ✅ | latest |
| G2 pulse animation on recording state | A | ✅ | latest |
| `latest_memory` on people list API | A | ✅ | latest |
| Fix: bad folder_id update in memories merge | A | ✅ | latest |
| G2 browser simulator framed (glasses form-factor) | A | ✅ | latest |
| Full demo run-through — no crashes | A+M | ✅ | verified |

---

## M6 — Submission *(Anton leads)*

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Demo video recorded (≤3 min) | A | ⏳ | — |
| All code pushed, repo public | A+M | ⏳ | — |
| DoraHacks submission (Track 01 Primary + Track 04 Secondary) | A | ⏳ | — |

> Submission copy ready in README.md — tagline, description, tech stack, why-it-wins.  
> Demo flow: G2 idle → turn → person card → long-press → scan → save → Telegram people radar.

---

## Fallback priority

Cut in this order — demo stays intact:

1. **Cut first:** M4 voice pipeline → demo with seed data. Both surfaces still demo perfectly.
2. **Cut second:** Merge animation → keep merge logic, skip animation.
3. **Cut third:** Contact sync → manually seed the DB.
4. **Never cut:** G2 spatial cards (Megh's M2) + Telegram card grid (Anton's M1). These two moments together are what no other team has.
