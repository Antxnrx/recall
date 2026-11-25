# Milestones — Recall

Living tracker. Updated after every meaningful commit.  
Status key: ✅ Done · 🔄 In Progress · ⏳ Pending · ❌ Blocked  
Owner key: **A** = Anton · **M** = Megh

---

## Work split overview

| Surface | Owner | Why |
|---|---|---|
| Telegram Mini App (all UI + design) | **Anton** | Design-heavy, your strongest surface |
| G2 card HTML/CSS rendering | **Anton** | Visual layer of the G2 experience |
| Backend API routes + Supabase | **Megh** | Infra + data layer |
| Voice pipeline (Groq + Claude) | **Megh** | Backend AI integration |
| G2 Even Hub app + IMU tracking | **Megh** | SDK integration + hardware logic |
| Telegram Bot + contact sync | **Megh** | Bot infra |
| Demo video + submission | **Anton** | Presentation + polish |

**Parallel start:** Anton and Megh can work fully independently from M1 onward.  
**Sync point:** M4 — Anton's Mini App + Megh's backend meet for end-to-end integration.

---

## M0 — Foundation
> Everything that must exist before product code starts.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Repo initialized + all docs pushed | A | ✅ | `ad31a0c` |
| Backend + Telegram app scaffolded, Supabase schema deployed | A+M | ✅ | `c2bb5c6` |
| `SUPABASE_SERVICE_KEY` added to `backend/.env` | M | ⏳ | — |
| `TELEGRAM_BOT_TOKEN` added — register via @BotFather | M | ⏳ | — |
| `ANTHROPIC_API_KEY` + `GROQ_API_KEY` added to `backend/.env` | M | ⏳ | — |
| Even Hub simulator installed (`npm i -g @evenrealities/evenhub-simulator`) | M | ⏳ | — |
| `backend` health endpoint confirmed returning 200 | M | ⏳ | — |
| Telegram Mini App blank page opens in Telegram without crash | A | ⏳ | — |

**Go/No-Go:** `GET /api/health` → 200. Mini App opens in Telegram.

---

## M1 — Telegram Mini App: Static *(Anton)*
> Full visual UI on mock data. Design locked. No real data yet.  
> Megh: unblocked to work on M2-backend in parallel.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Shared TypeScript types (`Person`, `Folder`, `Memory`) | A | ⏳ | — |
| API client (`src/lib/api.ts`) with mock data fallback | A | ⏳ | — |
| Role badge color system (Builder/Trader/Creator/Investor/Protocol/Other) | A | ⏳ | — |
| `PlayerCard` component (name, badge, level, topics, memory snippet) | A | ⏳ | — |
| `FolderCard` component (name, date range, people count, avatar stack) | A | ⏳ | — |
| Home screen — 2-col folder grid | A | ⏳ | — |
| Folder view — 2–3 col card grid with role filter chips | A | ⏳ | — |
| Card detail — bottom sheet (avatar, stats, memories timeline, Telegram history) | A | ⏳ | — |
| Folder rename (long press → input → save) | A | ⏳ | — |
| Merge selection UI (long press → multi-select → Merge button appears) | A | ⏳ | — |
| Merge animation (two folder cards collide → one) | A | ⏳ | — |
| Telegram haptics on all tap interactions | A | ⏳ | — |
| Dark theme wired to Telegram CSS variables | A | ⏳ | — |
| All routes connected and navigable (Home → Folder → Card) | A | ⏳ | — |

**Go/No-Go:** Full UI navigable with mock data, merge animation plays, looks finished on mobile.

---

## M2 — Backend API + Telegram Bot *(Megh)*
> All routes live, contact sync working, role classification pipeline running.  
> Anton: unblocked to swap mock data for real API calls.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Telegram `initData` HMAC validation middleware | M | ⏳ | — |
| `POST /api/auth/telegram` — validate + return user session | M | ⏳ | — |
| `GET /api/people` + `GET /api/people/:id` | M | ⏳ | — |
| `POST /api/people` + `PATCH /api/people/:id` | M | ⏳ | — |
| `GET /api/folders` + `POST /api/folders` | M | ⏳ | — |
| `PATCH /api/folders/:id` — rename | M | ⏳ | — |
| `POST /api/folders/merge` — merge + unified profiles | M | ⏳ | — |
| Telegram Bot `/start` handler + Mini App launch button | M | ⏳ | — |
| `POST /api/telegram/sync` — fetch mutual contacts, store in DB | M | ⏳ | — |
| Claude role + topic classification pipeline | M | ⏳ | — |
| Today's folder auto-created on first contact sync | M | ⏳ | — |
| Seed data script (3–4 realistic people, 2 folders) | M | ⏳ | — |

**Go/No-Go:** `POST /api/telegram/sync` creates real people cards. Merge endpoint unifies profiles. Seed data visible.

---

## M3 — G2 App: Display Layer *(Megh builds SDK, Anton builds cards)*
> Spatial experience working in simulator. No voice yet.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Even Hub app scaffold (`app.json`, `index.html`) | M | ⏳ | — |
| IMU control wired (`imuControl`, gyro event listener) | M | ⏳ | — |
| Yaw accumulation + 6-zone detection (60°/zone, ±10° dead zone) | M | ⏳ | — |
| Calibration on double-tap (sets 0° baseline) | M | ⏳ | — |
| Zone → person mapping fetched from backend on app load | M | ⏳ | — |
| Card surfaces on zone change, dismisses on exit | M | ⏳ | — |
| `renderCard(person)` — G2-formatted HTML from person object | **A** | ⏳ | — |
| Idle state display (compass arc: `← MEGH · — · RYAN →`) | **A** | ⏳ | — |
| Building state display (`● SCANNING... / "LayerZero" / nod to save`) | **A** | ⏳ | — |
| Card CSS — monochrome, 42-col max, clean monospace typography | **A** | ⏳ | — |

**Go/No-Go:** Simulate IMU in Even Hub → correct cards surface per zone. Card layout is legible at 576×288.

---

## M4 — Full Pipeline + Integration *(Megh builds pipeline, Anton connects Mini App)*
> End-to-end golden path: capture on G2 → memory in Telegram.

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Temple tap → mic open (`audioControl` wired on G2) | M | ⏳ | — |
| PCM audio streamed to backend in 2s chunks | M | ⏳ | — |
| `POST /api/voice/chunk` — Groq Whisper STT | M | ⏳ | — |
| Claude entity extraction on transcript | M | ⏳ | — |
| Live entity snippets returned to G2 (shown in Building card) | M | ⏳ | — |
| Nod gesture saves person + memory to knowledge graph | M | ⏳ | — |
| Saved person auto-assigned to their capture zone | M | ⏳ | — |
| `POST /api/voice/finalize` — finalise session | M | ⏳ | — |
| Telegram Mini App wired to real backend (replace mock data) | **A** | ⏳ | — |
| New person from G2 appears in today's Telegram folder (≤10s) | A+M | ⏳ | — |

**Golden path (must work for demo):**
> G2: face empty zone → simulate voice → snippets build live → nod  
> Telegram: open app → today's folder → new player card with correct role + topics

**Go/No-Go:** Golden path works end-to-end without manual intervention.

---

## M5 — Polish *(both)*

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Loading skeletons on card grid + folder grid | A | ⏳ | — |
| Empty states (no folders, no cards, no memories) | A | ⏳ | — |
| Error states (offline fallback, API timeout) | A | ⏳ | — |
| G2 card truncation (long names/topics capped gracefully) | A | ⏳ | — |
| `Set direction` button on card detail → assigns to G2 zone | A | ⏳ | — |
| Search bar in Telegram Mini App | A | ⏳ | — |
| Realistic demo seed data seeded in DB | M | ⏳ | — |
| README with actual setup + run instructions | M | ⏳ | — |
| Full demo run-through — no crashes | A+M | ⏳ | — |

**Go/No-Go:** Demo script runs clean start to finish.

---

## M6 — Submission *(Anton)*

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Demo video recorded (≤3 min, simulator or G2) | A | ⏳ | — |
| Repo public, all code pushed, README complete | A+M | ⏳ | — |
| DoraHacks form submitted (Track 01 Primary + Track 04 Secondary) | A | ⏳ | — |

---

## Fallback priority (if time is tight)

Cut in this order — demo stays intact:

1. **Cut first:** M4 voice pipeline → demo with pre-seeded data. G2 spatial + Telegram Mini App still wins.
2. **Cut second:** Merge animation → keep merge logic, skip the animation.
3. **Cut third:** Telegram contact sync → manually seed DB.
4. **Never cut:** M3 G2 spatial display (Megh) + M1 Telegram card grid (Anton). These are the demo moments no other team has.
