# Milestones — Recall

Living tracker. Updated after every meaningful commit.  
Status key: ✅ Done · 🔄 In Progress · ⏳ Pending · ❌ Blocked

---

## M0 — Foundation
> Everything that must exist before product code starts.

| Task | Status | Last commit |
|---|---|---|
| Repo initialized + docs pushed (PRD, TRD, BRD, Milestones) | ✅ | `ad31a0c` |
| Telegram Bot registered via @BotFather, token saved | 🔄 | — |
| Supabase project created (`zvifzpfnomjhskumjvqp`, ap-south-1), schema deployed | ✅ | `pending` |
| Backend skeleton scaffolded (Hono + health endpoint, deps installed) | ✅ | `pending` |
| Telegram Mini App scaffolded (React + Vite + Tailwind, deps installed) | ✅ | `pending` |
| Even Hub simulator installed (`npm install -g @evenrealities/evenhub-simulator`) | 🔄 | — |

**Remaining for M0 close:**
- Add `SUPABASE_SERVICE_KEY` to `backend/.env` — get from [Supabase dashboard → Settings → API](https://supabase.com/dashboard/project/zvifzpfnomjhskumjvqp/settings/api)
- Add `TELEGRAM_BOT_TOKEN` to `backend/.env` after @BotFather setup
- Run `! npm install -g @evenrealities/evenhub-simulator`
- Run `cd backend && npm run dev` → confirm health endpoint returns 200

**Go/No-Go:** API health check returns 200. Mini App opens in Telegram without crashing.

---

## M1 — Telegram Mini App: Static
> Full visual UI on mock data. Design locked. No real data yet.

| Task | Status | Last commit |
|---|---|---|
| Player card component (name, role badge, level, topics, memory snippet) | ⏳ | — |
| Role badge color system (Builder / Trader / Creator / Investor / Protocol / Other) | ⏳ | — |
| Home screen — folder grid (2-col) | ⏳ | — |
| Folder view — card grid (2–3 col) | ⏳ | — |
| Card detail — bottom sheet (full profile, stats, timeline) | ⏳ | — |
| Folder rename (long press → input → save) | ⏳ | — |
| Merge selection UI (multi-select + Merge button) | ⏳ | — |
| Merge animation (folders collide into one) | ⏳ | — |
| Dark theme + Telegram haptics on all interactions | ⏳ | — |
| All routes connected and navigable | ⏳ | — |

**Go/No-Go:** Full UI navigable with mock data. Merge animation plays. Looks finished.

---

## M2 — Telegram Mini App: Live
> Real Telegram contacts generating real player cards.

| Task | Status | Last commit |
|---|---|---|
| Bot `/start` handler + Mini App launch button | ⏳ | — |
| `initData` HMAC validation on backend | ⏳ | — |
| Contact sync endpoint (mutual contacts → DB) | ⏳ | — |
| Claude role + topic classification pipeline | ⏳ | — |
| Today's folder auto-created on first sync | ⏳ | — |
| Mini App loads real data from backend | ⏳ | — |
| Folder rename + merge persist to DB | ⏳ | — |
| Unified profiles on merge (same person across folders) | ⏳ | — |

**Go/No-Go:** Real contacts appear as player cards with AI-generated badges. Merge two folders, rename, unified card shows.

---

## M3 — G2 App: Display
> Spatial experience working in simulator. No voice yet.

| Task | Status | Last commit |
|---|---|---|
| Even Hub app scaffold (`app.json`, `index.html`, `main.js`) | ⏳ | — |
| IMU control wired (`imuControl`, event listener) | ⏳ | — |
| Yaw accumulation from gyroscope deltas | ⏳ | — |
| 6-zone detection (60° per zone, ±10° dead zone) | ⏳ | — |
| Calibration on double-tap | ⏳ | — |
| Card renderer (G2-formatted HTML from person object) | ⏳ | — |
| Zone → person mapping fetched from backend | ⏳ | — |
| Card surfaces on zone change, dismisses on exit | ⏳ | — |
| Idle state (compass arc with zone labels) | ⏳ | — |
| Building state (empty zone, ambient listening indicator) | ⏳ | — |

**Go/No-Go:** Simulate IMU left/right → correct cards surface. Unassigned zones show idle.

---

## M4 — Full Pipeline
> End-to-end working. Capture on G2 → memory appears in Telegram.

| Task | Status | Last commit |
|---|---|---|
| Temple tap → mic open (`audioControl` wired) | ⏳ | — |
| PCM audio streamed to backend in 2s chunks | ⏳ | — |
| Groq Whisper STT processing audio | ⏳ | — |
| Claude entity extraction on transcript | ⏳ | — |
| Live snippets shown in Building card as audio processes | ⏳ | — |
| Nod gesture saves person + memory to knowledge graph | ⏳ | — |
| Saved person auto-assigned to their capture zone | ⏳ | — |
| New person appears in today's Telegram folder (≤10s) | ⏳ | — |

**Go/No-Go:** Golden path — simulate voice on G2, nod, open Telegram, see the card — works without manual steps.

---

## M5 — Polish
> Everything that makes it look finished.

| Task | Status | Last commit |
|---|---|---|
| Loading, error, and empty states on all async operations | ⏳ | — |
| G2 card truncation (long names/topics handled) | ⏳ | — |
| Demo seed data in DB (3–4 cards, 2 folders, 1 merged event) | ⏳ | — |
| `Set direction` button on card detail → assigns to G2 zone | ⏳ | — |
| Search working in Telegram Mini App | ⏳ | — |
| README updated with actual setup instructions | ⏳ | — |
| Full demo run-through without crashes | ⏳ | — |

**Go/No-Go:** Demo script runs clean, start to finish, no blank screens.

---

## M6 — Submission
> Ship it.

| Task | Status | Last commit |
|---|---|---|
| Demo video recorded (≤3 min) | ⏳ | — |
| Repo public, all code pushed, README complete | ⏳ | — |
| DoraHacks form submitted (Track 01 Primary + Track 04 Secondary) | ⏳ | — |

---

## Fallback priority

If time gets tight, cut in this order — the demo stays intact:

1. **Cut first:** M4 voice pipeline → demo with pre-seeded data only. G2 + Telegram still demo perfectly.
2. **Cut second:** Merge animation → keep merge functionality, skip animation.
3. **Cut third:** Telegram contact sync → use manually seeded data.
4. **Never cut:** M3 (G2 spatial display) and M1 (Telegram player card grid). These are the two moments no other submission has.
