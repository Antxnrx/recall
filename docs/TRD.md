# Technical Requirements Document — Recall

**Version:** 2.0
**Date:** November 26, 2026
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)
**Authors:** Anton Raj Singh, Megh Vyas

---

## 1. System architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                         CLIENT SURFACES                           │
├───────────────────────────┬──────────────────────────────────────┤
│  G2 Even Hub app          │  Telegram                             │
│  (Vite + TS + SDK 0.0.16) │  Bot (grammY) + Mini App (React)      │
│                           │                                      │
│  - Next-meeting card      │  - /pair, Google connect button       │
│  - Attendee player cards  │  - QR connect (/start <code>)         │
│  - Running late + undo    │  - Ask-to-Remember receipts           │
│  - Hold-to-talk (wearer   │  - Same Card (other side)             │
│    voice only)            │  - Follow-up drafts, T-10 nudges      │
│  - Same Card + Lock       │  - Vault: folders, cards, search      │
└─────────────┬─────────────┴───────────────────┬──────────────────┘
              │ HTTPS + CORS (whitelisted)       │ initData HMAC / webhook
              └───────────────┬──────────────────┘
                              │
              ┌───────────────▼────────────────┐
              │  BACKEND  (Hono on Node 22)     │
              │  - Pairing + device tokens      │
              │  - Google OAuth + Calendar/Gmail│
              │  - Actions + reverse patches    │
              │  - Voice: PCM → WAV → Groq      │
              │  - Claude: intent / extraction /│
              │    drafts (strict JSON)         │
              │  - Receipts + Same Card engine  │
              │  - Bot webhook (grammY)         │
              └───────────────┬────────────────┘
                              │
              ┌───────────────▼────────────────┐
              │  Supabase (Postgres)            │
              └────────────────────────────────┘
```

**Why a backend in the middle:** the Even WebView can only call origins whitelisted in `app.json`, and they must answer CORS. API keys and Google tokens must never ship in the `.ehpk` (it's extractable). Google sign-in cannot run inside an embedded WebView. A Telegram bot can only message users who have started it.

---

## 2. Tech stack

| Layer | Technology | Reason |
|---|---|---|
| G2 app | **Vite + TypeScript**, `@evenrealities/even_hub_sdk@0.0.16`, `@evenrealities/pretext` | Official templates use Vite (v1 said "no bundler" — that was wrong). pretext measures text so pages never overflow |
| Simulator | `@evenrealities/evenhub-simulator@0.9.5` with `--automation-port` | Scripted demo recording |
| Telegram Mini App | React + Vite + Tailwind, `@twa-dev/sdk` | Already scaffolded |
| Bot | grammY | Already a dependency |
| Backend | Hono on Node 22 (`@hono/node-server`), TypeScript | Already scaffolded; host on Railway/Fly/Render for a stable HTTPS origin |
| Database | Supabase (Postgres) | Already deployed (v1 schema) |
| STT | Groq `whisper-large-v3-turbo` | $0.04/audio hour, 216× real-time |
| LLM | Claude (Anthropic API) | Strict JSON for intent, extraction, Same Card, drafts |
| Time parsing | `chrono-node` | Deterministic times under the LLM |
| Google | `googleapis` (Calendar v3, Gmail v1) | Official client |
| Tests | Vitest, `@maticsh/testing` | Unit tests, SDK page-limit validation, app.json lint |

---

## 3. G2 Even Hub app

### 3.1 App structure

```
g2-app/
├── app.json
├── index.html
├── vite.config.ts
├── public/icon.png               # 24×24 greyscale
└── src/
    ├── main.ts                   # await waitForEvenAppBridge() before anything
    ├── bridge.ts                 # wrapper with timeouts
    ├── state.ts                  # page state machine
    ├── pages/
    │   ├── pairing.ts
    │   ├── idle.ts
    │   ├── next.ts               # next-meeting card
    │   ├── attendee.ts           # player card on lens
    │   ├── lateList.ts
    │   ├── confirm.ts
    │   ├── undo.ts
    │   ├── listening.ts
    │   ├── proposedNote.ts
    │   ├── sameCard.ts
    │   └── error.ts
    ├── audio.ts                  # capture + wearer-only filter
    ├── api.ts
    └── text.ts                   # byte limits + pagination
```

### 3.2 Even Hub SDK usage (corrected from v1)

| Need | Correct call (SDK 0.0.16) |
|---|---|
| Bootstrap | `const bridge = await waitForEvenAppBridge()` |
| First page | `bridge.createStartUpPageContainer(new CreateStartUpPageContainer({...}))` — once |
| Change page | `bridge.rebuildPageContainer({...})` — re-send `menuObject` each time |
| Live text (countdowns) | `bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID, containerName, content }))` — no flicker; IDs must match |
| Input | `bridge.onEvenHubEvent(e => …)` → `e.listEvent`, `e.textEvent`, `e.sysEvent`, `e.audioEvent` |
| Gestures | `OsEventTypeList.CLICK_EVENT=0` (may arrive as `undefined`), `SCROLL_TOP_EVENT=1`, `SCROLL_BOTTOM_EVENT=2`, `DOUBLE_CLICK_EVENT=3`, `LONG_PRESS_EVENT=9`, `LONG_PRESS_RELEASE_EVENT=10` |
| Mic | `bridge.audioControl(true, AudioInputSource.Glasses)` → `e.audioEvent.audioPcm` (PCM 16 kHz s16le mono), `.speakerRole` (`self`/`other`/`unknown`), `.direction` (raw int16 or null) |
| Lifecycle | `FOREGROUND_ENTER_EVENT=4` re-arm; `FOREGROUND_EXIT_EVENT=5` stop |
| Device | `bridge.getDeviceInfo()` → `isWearing`, `batteryLevel` |
| Storage | `bridge.setLocalStorage` / `getLocalStorage` |
| Exit | `bridge.shutDownPageContainer(1)` on root double tap |

**Not in the SDK (v1 assumed them):** `EvenHub.on('imu')`, `IMUInputPace.SLOW`, `{ gyroscope }`, background execution, a monospaced font, fades/animations, an `"imu"` permission. (IMU exists as `bridge.imuControl(true, ImuReportPace.P500)` → `sysEvent.imuData.{x,y,z}` with undocumented units; the simulator always returns null.)

**Display rules:** max 4 image + 8 other containers; exactly one `isEventCapture: 1`; text ~1,000 bytes on create/rebuild and 2,000 on upgrade; list items ≤ 63 bytes, ≤ 20 items; one fixed non-monospaced font; no emoji; brightness 0–4 (avoid 0).

### 3.3 Page state machine

```
PAIRING ──paired──► IDLE ──event ≤60 min──► NEXT
NEXT ──tap──► LATE_LIST ──tap option──► CONFIRM ──tap──► UNDO(5s) ──► NEXT
NEXT ──swipe down──► ATTENDEE[i] ──swipe──► ATTENDEE[i+1]
NEXT/ATTENDEE/IDLE ──long press──► LISTENING ──release──► PROPOSED_NOTE
PROPOSED_NOTE ──tap──► SAVED (receipt sent) ──► SAME_CARD (if connected) ──tap──► LOCKED
any ──double tap──► back / cancel ; root double tap ──► system exit
```

### 3.4 Screen specs (576×288)

```
NEXT · 8 min                          brightness 4
Design review · 3 people              brightness 3
tap: late   ↓ people   hold: note     brightness 1
```

```
SARAH K · LayerZero · PM
Met: Daos Week · 30 Nov
Last: ships in March  ✓
You owe: audit report (Fri)
↓ next   hold: add note
```

```
RUNNING LATE?
▶ Push 10   → 15:10
  Push 15   → 15:15
  Send "10 late"
```

```
MOVED → 15:15 · guests notified
UNDO (5)                              ← textContainerUpgrade 5…1
```

```
SAVE ABOUT SARAH?
ships in March · wants audit
You owe: audit report (Fri)
tap save · double-tap discard
```

```
SAME CARD · Sarah
You owe: audit report · Fri
They owe: intro to Raj
tap: lock   (Sarah: locked ✓)
```

### 3.5 Voice capture and the wearer-only filter

```ts
bridge.onEvenHubEvent((e) => {
  const a = e.audioEvent;
  if (!a || !capturing) return;
  // Fail closed: keep only frames the Even app classifies as the wearer.
  if (a.source === AudioInputSource.Glasses && a.speakerRole !== AudioSpeakerRole.Self) {
    if (!DEV_SIMULATE_ROLES) return;      // simulator reports Unknown → dev toggle, labelled in UI
  }
  buffer.push(a.audioPcm);
});
```

- `speakerRole` is "the App audio algorithm result, not a firmware identity assertion" — accuracy unknown, so it is a privacy filter that fails closed, not a security guarantee. Hold-to-talk remains the primary boundary.
- On release: concatenate, cap at 15 s, POST to `/api/voice` (binary). Backend wraps as WAV (16 kHz, 16-bit, mono) for Groq.

### 3.6 app.json

```json
{
  "package_id": "app.recall.glasses",
  "edition": "202601",
  "name": "Recall",
  "version": "0.2.0",
  "min_sdk_version": "0.0.16",
  "entrypoint": "index.html",
  "permissions": [
    { "name": "network", "desc": "Talks to the Recall server to read and update your calendar and people notes.", "whitelist": ["https://api.recall.example"] },
    { "name": "g2-microphone", "desc": "Hears your voice only while you hold the touchpad. Other voices are discarded." }
  ],
  "supported_languages": ["en"]
}
```
(Replace the placeholder origin with the deployed backend.)

---

## 4. Telegram bot and Mini App

### 4.1 Bot commands and flows (grammY)

| Trigger | Behaviour |
|---|---|
| `/start` | Welcome + **Open Recall** (Mini App) button |
| `/start <connectCode>` | QR connect: link the scanner to the code owner (consent), create/refresh both cards, file in today's folder |
| `/pair <CODE>` | Link a G2 device; reply with **Connect Google Calendar** (URL button → OAuth in browser) |
| Receipt message | "Megh saved a note about you: …" + inline **Approve · Edit · Delete** |
| Same Card message | "Next steps with Megh" + **Lock** (or open in Mini App) |
| Follow-up delivery | Claude draft + **Share** (`switch_inline_query`) so the user sends it as themselves |
| T-10 nudge | "Design review in 10 min · open Recall" |
| Pit crew (stretch) | `/cue <text>` from a linked teammate → card on the wearer's lens; ✓ edited in when acknowledged |

Constraints: bots can only message users who started them; bots can't see other bots' messages; no access to users' contacts or DMs.

### 4.2 Mini App

```
telegram-app/src/
├── lib/api.ts            # initData on every request
├── pages/
│   ├── Home.tsx          # folders grid
│   ├── Folder.tsx        # player cards grid + role filter
│   ├── Person.tsx        # bottom sheet: profile, notes w/ consent status, promises
│   ├── MyQR.tsx          # your connect QR
│   ├── Receipt.tsx       # what someone saved about me: approve / edit / delete
│   └── SameCard.tsx      # shared next steps: lock
└── components/PlayerCard.tsx, FolderCard.tsx, RoleBadge.tsx
```

`@twa-dev/sdk`: `WebApp.ready()`, `expand()`, theme variables, `MainButton` for Lock / Save, `HapticFeedback` on taps.

---

## 5. Backend

### 5.1 API routes

| Method | Route | Owner | Purpose |
|---|---|---|---|
| GET | `/api/health` | M | Health |
| POST | `/api/pair/start` | M | Device → `{ code, deviceToken }` |
| GET | `/api/pair/status` | M | Device polls until paired |
| GET | `/oauth/google/start` · `/oauth/google/callback` | M | Browser OAuth |
| GET | `/api/next` | M | Next event + attendee cards (pre-formatted ≤63-byte lines) |
| POST | `/api/late` `{ eventId, option }` | M | Pending action + confirm text |
| POST | `/api/actions/:id/confirm` · `/undo` | M | Execute / reverse |
| POST | `/api/voice` (PCM) | M | STT → intent or note extraction |
| POST | `/api/notes/confirm` | M | Save note → triggers receipt |
| GET/POST | `/api/same-card/:meetingId` · `/lock` | M | Shared card state + lock |
| POST | `/api/telegram/webhook` | A | grammY bot |
| GET | `/api/people` · `/api/people/:id` | A | Vault |
| GET/PATCH | `/api/folders` · `/api/folders/:id` | A | Folders, rename |
| GET/POST | `/api/receipts/:id` · `/approve` · `/edit` · `/delete` | A | Consent actions |
| GET | `/api/me/qr` | A | Connect code + QR |

Device calls: `Authorization: Bearer <deviceToken>`. Mini App calls: Telegram `initData` validated by HMAC.

### 5.2 Voice pipeline

1. `/api/voice` receives PCM → WAV → Groq Whisper → transcript (memory only).
2. Claude classifies: **command** (late/move/clarify) or **note**.
3. Command → intent JSON `{ intent, minutes, target_time_text, confidence }` → `chrono-node` resolves time → pending action.
4. Note → extraction JSON:
```json
{
  "person_hint": "Sarah",
  "company": "LayerZero",
  "role_badge": "Protocol",
  "topics": ["ships in March"],
  "commitments": [{ "who": "me", "what": "send audit report", "due_text": "Friday" }]
}
```
5. Person resolved against the current meeting's attendees and the vault; ambiguous → clarify card.
6. Transcript discarded after extraction.

### 5.3 Receipts engine
- On `notes/confirm`: if the person is connected (has started the bot), create `receipts` row and send the Telegram message.
- Approve → status `approved`. Edit → Mini App form; new text replaces old, status `edited`. Delete → hard delete of the note, status `deleted`, owner sees "removed at their request".
- If not connected: note is kept only as meeting-scoped context (title + your promises), never as a profile note — default policy, switchable for demo.

### 5.4 Same Card engine
- After a meeting ends (or on demand), merge both sides' commitments for that meeting into one card (Claude dedupes and phrases; deterministic owner tags).
- `same_cards.status`: `proposed` → `locked_by_a` / `locked_by_b` → `locked`.
- On `locked`: Claude drafts a follow-up per person → bot delivers with Share; due dates → reminders.

### 5.5 Database schema (v2)

The v1 schema (`people`, `memories`, `folders`, `folder_people`, `zone_assignments`) is already deployed. Migration `002_recall_v2.sql`:

```sql
-- Users and devices
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint unique not null,
  telegram_username text,
  display_name text,
  google_email text,
  google_tokens_enc bytea,
  tz text default 'UTC',
  connect_code text unique,
  created_at timestamptz default now()
);

create table if not exists devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  device_token_hash text unique not null,
  pairing_code text,
  pairing_expires_at timestamptz,
  paired_at timestamptz
);

-- People: v1 columns kept; add consent + linkage
alter table people add column if not exists email text;
alter table people add column if not exists company text;
alter table people add column if not exists linked_user_id uuid references users(id);
alter table people add column if not exists connected_via text default 'calendar'; -- 'qr' | 'calendar' | 'voice'
alter table people add column if not exists connected_at timestamptz;

-- Memories: no raw transcripts; consent status
alter table memories drop column if exists raw_transcript;
alter table memories add column if not exists consent_status text default 'pending'; -- pending|approved|edited|private
alter table memories add column if not exists edited_by_subject boolean default false;

-- Commitments (you owe / they owe)
create table if not exists commitments (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references users(id) on delete cascade,
  person_id uuid references people(id) on delete cascade,
  meeting_event_id text,
  who text not null check (who in ('me','them')),
  what text not null,
  due_at timestamptz,
  status text default 'open' check (status in ('open','done','dropped')),
  created_at timestamptz default now()
);

-- Receipts (Ask-to-Remember)
create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid references memories(id) on delete set null,
  owner_user_id uuid references users(id) on delete cascade,
  subject_user_id uuid references users(id) on delete cascade,
  status text not null default 'sent' check (status in ('sent','approved','edited','deleted')),
  sent_at timestamptz default now(),
  acted_at timestamptz
);

-- Same Card
create table if not exists same_cards (
  id uuid primary key default gen_random_uuid(),
  meeting_event_id text,
  user_a uuid references users(id) on delete cascade,
  user_b uuid references users(id) on delete cascade,
  items jsonb not null,                -- [{who:'a'|'b', what, due_at}]
  locked_a_at timestamptz,
  locked_b_at timestamptz,
  status text default 'proposed' check (status in ('proposed','locked'))
);

-- Actions (calendar writes + undo)
create table if not exists actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  type text not null check (type in ('push','late_note','move_to')),
  event_id text not null,
  payload jsonb not null,
  reverse_payload jsonb,
  status text not null default 'pending' check (status in ('pending','done','undone','failed','expired')),
  created_at timestamptz default now(),
  executed_at timestamptz,
  undone_at timestamptz
);

-- v1 IMU zones are no longer used
drop table if exists zone_assignments;
```

### 5.6 Google integration

| Operation | Call |
|---|---|
| Next event | `events.list` (primary, now → +60 min, `singleEvents`, `orderBy=startTime`), skip all-day/declined |
| Push | `events.patch` start/end, `sendUpdates=all` — only if `organizer.self` |
| Late note | Gmail `drafts.create` → send on confirm (or Telegram if the organiser is connected) |
| Undo | `events.patch` with stored original start/end |

OAuth app in Testing mode for the hackathon (refresh tokens ~7 days). Scopes: `calendar.events`, `gmail.compose`.

---

## 6. Testing and evaluation

| Test | Proves |
|---|---|
| Time parser (30 phrases) | Deterministic times |
| Organiser branch | Never patches someone else's event |
| Undo | Exact restore |
| No destructive calls | No `events.delete` / attendee edits |
| Wearer-only filter | Frames with `other`/`unknown` never reach `/api/voice` (unit test with fixtures) |
| Receipt delete | Hard delete: row gone, no copies |
| Same Card lock | Follow-ups only after both locks |
| SDK page limits + app.json lint (`@maticsh/testing`) | Store-review readiness |
| **Intent eval (50 utterances)** | Accuracy % |
| **Extraction eval (30 notes)** | Field accuracy, commitment owner accuracy |
| **Latency (30 runs)** | Medians for tap→confirm, confirm→Calendar, voice→card, save→receipt |

---

## 7. Build timeline (IST)

| Day | Megh (G2 + pipeline) | Anton (Telegram) | Exit criterion |
|---|---|---|---|
| **26 Nov** | Backend deploy; pairing; Google OAuth; `/next`; `/late` + confirm + undo; G2 pages on fixtures | Bot `/start`, `/pair`, QR connect; Mini App skeleton (Home, Folder, Person); migration 002 | **Push 15 moves a real event; a QR scan creates a card** |
| **27 Nov** | Voice → Groq → intent/extraction; wearer-only filter; attendee cards; proposed note; Same Card endpoint + lens view | Receipts (approve/edit/delete); Same Card view + Lock; follow-up delivery with Share | **Dictated note → card → receipt → edit; both lock → follow-ups delivered** |
| **28 Nov** | Tests, evals, latency; `.ehpk`; no-keys demo mode; scripted recording | Vault polish (search, rename, role filter); T-10 nudge; seed data; stretch only if all green | Repeatable recorded run; numbers in README |
| **29 Nov** | Freeze 15:00 · video · README evidence pack · **submit by 22:00** | | Submitted |

---

## 8. Environment variables

```
# Backend
PORT=3000
PUBLIC_BASE_URL=
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
JWT_SECRET=
TOKEN_ENC_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
ANTHROPIC_API_KEY=
GROQ_API_KEY=
DEMO_MODE=false

# Telegram Mini App (Vite)
VITE_API_URL=
VITE_BOT_USERNAME=recallg2_bot

# G2 app (Vite)
VITE_API_BASE=
VITE_DEV_SIMULATE_ROLES=false
```

---

## 9. Key technical risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Google OAuth + pairing eats day 1 | Medium | Start first; Cloud project + test users today |
| Whitelist/CORS works locally, fails on device | Medium | Deploy backend day 1; test against real origin |
| `speakerRole` is `unknown` in the simulator | Certain | Hold-to-talk boundary + labelled dev toggle; claim the filter honestly |
| Receipts need the other person to have started the bot | Certain | QR connect is the consent step; demo with a second Telegram account |
| Claude mis-assigns who owes what | Medium | Deterministic owner tags from speaker (wearer = "me"); confirm card; eval |
| Same Card needs two users | Certain | Two simulator windows, or Mini App as the second view |
| Testing-mode Google tokens expire (~7 days) | Certain | Re-pair before recording |
| Scope creep | High | Cut order in MILESTONES; nothing stretch before P0–P1 are real |

---

## 10. Implementation notes (`megh's` branch)

The backend, bot, Mini App and G2 app follow this TRD with these concrete choices; [DEVELOPING.md](../DEVELOPING.md) has setup, deployment and the Mini App API contract.

- **Layout:** `backend/src/{app,deps,config,index}.ts`, `services/` (meetings, notes, glass, sameCard, pairing, googleAuth, interpreter, ledger, events), `providers/` (Google Calendar, Gmail, Groq + fakes), `store/` (in-memory + Supabase). `g2-app/src/core/` is a pure state machine + renderer; `g2-app/src/main.ts` is the only file that touches the SDK.
- **Migration:** `backend/supabase/migrations/002_recall_v2.sql` supersedes the §5.5 sketch (adds `consent_ledger` with an append-only trigger, `undo_deadline` on actions, RLS on new tables; users keyed by `telegram_id` with a `status_token`).
- **Routes (actual):** `/api/pair/start`, `/api/pair/status`, `/internal/pair/claim`, `/internal/users/by-telegram/:id`, `/oauth/google/start|callback`, `/api/me`, `/api/next`, `/api/late/options`, `/api/late`, `/api/actions/:id/confirm|undo`, `/api/capture`, `/api/voice`, `/api/notes/:id/confirm|discard`, `/api/same-card`, `/api/same-card/:id`, `/api/same-card/:id/lock`, `/internal/same-card/:id`, `/internal/same-card/:id/lock`, `/api/ledger`; public `/s/:token` (+ `/state`, `/stream`, `/decline`) and `/l/:token` (+ `/lock`). Demo only: `/demo/claim`.
- **Lens layout:** three text containers (title brightness 4, body 3 with event capture, footer 1); updates only via `textContainerUpgrade`; falls back to `rebuildPageContainer` when the page already exists after a reload (create returns 1).
- **Claude:** `claude-opus-5-5`, `output_config.effort: low`, Zod structured outputs via `client.beta.messages.parse`, server-side refusal fallback (`fallbacks: "default"`); any API error or refusal falls back to the deterministic rules engine.
- **Late notes:** created as Gmail drafts and sent after 8 s (lens undo is 5 s), so undo deletes the draft and nothing is sent.

