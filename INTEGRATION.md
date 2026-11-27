# Integration guide — `megh's` branch

What this branch adds (the G2 workstream + backend), how to run it, and exactly where the Telegram workstream plugs in. Nothing here touches `telegram-app/`.

## What's in the branch

| Area | Path | Status |
|---|---|---|
| Backend API (Hono, Node 22) | `backend/src/` | Built, 46 tests passing |
| Supabase migration v1 → v2 | `backend/supabase/migrations/002_recall_v2.sql` | Written, **not yet applied** |
| G2 Even Hub app (Vite + TS + SDK 0.0.16) | `g2-app/` | Built, 29 tests passing, packs to `recall.ehpk` |
| Interpreter eval (50 commands, 10 notes) | `backend/evals/`, `npm run eval` | Rules engine: see README |
| Simulator screenshots | `docs/screenshots/` | Captured from `evenhub-simulator` 0.9.5 |

## Run it (no keys needed)

```bash
# 1. Backend in demo mode: fake calendar (two meetings seeded), fake mail, no keys
cd backend && npm install && npm run demo            # http://localhost:3000

# 2. Glasses app
cd g2-app && npm install
VITE_API_BASE=http://localhost:3000 npm run dev       # http://localhost:5173

# 3. Even simulator (separate terminal)
npx -p @evenrealities/evenhub-simulator evenhub-simulator http://localhost:5173 --automation-port 9898

# 4. Pair: the lens shows a 6-character code. In demo mode, claim it without Telegram:
curl -X POST localhost:3000/demo/claim -H 'content-type: application/json' -d '{"code":"ABC234"}'
```

Drive the simulator from a script: `curl -X POST localhost:9898/api/input -d '{"action":"click"}'` (`up`, `down`, `double_click`, `long_press`, `long_press_release`), screenshot with `curl localhost:9898/api/screenshot/glasses -o lens.png`.

Tests: `cd backend && npm test` · `cd g2-app && npm test` · production build: `npm run build` in both · package: `cd g2-app && npm run pack`.

**Scripted walkthrough (for the demo video):** with the three processes above running, `cd g2-app && ./scripts/demo-run.sh` pairs automatically (via the demo-only `/demo/pending-code`), then drives next meeting → people → Push 15 → confirm → undo → hold-to-talk note → save → "please don't", saving a lens screenshot at every step. Same run every time.

**CI:** `.github/workflows/ci.yml` runs type-check, tests, build and the eval for the backend, and tests + build for the G2 app, on every push and pull request.

## Production setup

1. Apply `backend/supabase/migrations/002_recall_v2.sql` in the Supabase SQL editor (idempotent; drops the unused `zone_assignments` table).
2. Fill `backend/.env` from `backend/.env.example` (secrets, Supabase, Google, Groq, Anthropic).
3. Deploy the backend to an always-on HTTPS host (Railway / Fly / Render paid tier) and set `PUBLIC_BASE_URL`. `backend/Dockerfile` builds a production image (Node 22 alpine, non-root, health check on `/api/health`). Its steps were verified by hand (clean install → build → prune dev deps → start → health check); the image itself wasn't built here (no Docker daemon).
4. Put that origin in `g2-app/app.json` → `permissions[0].whitelist` and `VITE_API_BASE`, then `npm run pack`.
5. Google Cloud: Web OAuth client, redirect `…/oauth/google/callback`, Calendar + Gmail APIs, app in **Testing** mode with test users (refresh tokens last ~7 days in Testing).

## Where the Telegram workstream plugs in

### 1. Internal HTTP routes (header `x-internal-secret: $INTERNAL_SECRET`)

| Route | Bot uses it for |
|---|---|
| `POST /internal/pair/claim` `{code, telegram:{id,username,first_name,last_name}}` | `/pair CODE`. Returns `{userId, name, googleConnectUrl, statusUrl}` → reply with a **Connect Google Calendar** URL button and keep `statusUrl` for the QR |
| `GET /internal/users/by-telegram/:id` | Mini App: who is this Telegram user, their `statusUrl` (QR) and Google status |
| `GET /internal/same-card/:id` | Show a Same Card to side B (a linked Recall user) |
| `POST /internal/same-card/:id/lock` `{telegramId}` | Side B taps **Lock** in Telegram |

### 2. Events (`deps.bus` in `backend/src/index.ts`)

```ts
deps.bus.on('pairing.claimed', ({ userId, telegramId, googleConnectUrl }) => …) // send the Google button
deps.bus.on('google.connected', ({ userId, email }) => …)                     // "Calendar connected ✓"
deps.bus.on('note.saved', ({ userId, personId, memoryId, content, commitments }) => …) // Ask-to-Remember receipt if person.linkedUserId
deps.bus.on('glass.declined', ({ userId, byName }) => …)                      // optional DM to the wearer
deps.bus.on('samecard.locked', ({ cardId, userA, userB, personId, followUps }) => …) // deliver followUps.a / .b with a Share button
deps.bus.on('late.sent', ({ userId, eventId, to }) => …)
```

Types: `backend/src/services/events.ts`. Mount bot/Mini App routes on `app` in `backend/src/index.ts`; all services are on `deps` (`deps.store`, `deps.sameCards`, `deps.glass`, …).

### 3. What Anton's side still owns
- Bot `/start`, `/pair`, QR connect `/start <code>` → create both people with `linkedUserId` set (that's what turns receipts on).
- Receipts: Approve / Edit / Delete (update `memories.consent_status`, hard delete on Delete, write `receipts` rows).
- Mini App: vault, person sheet with consent status, **Who remembers me**, My QR (from `statusUrl`).

## Public pages built into the backend (work without Telegram)

| URL | What it is |
|---|---|
| `/s/:statusToken` | **Glass Status**: live "mic off / listening to Megh only", and **Please don't note me** (blocks any note from that capture and the next 2 minutes, server-side) |
| `/l/:signedToken` | **Same Card** for the other person: see next steps, **Lock** — the one-person judge path |
| `/oauth/google/start`, `/oauth/google/callback` | Google sign-in in the system browser (blocked inside the Even WebView) |

## Behaviour worth knowing

- **Writes are staged, confirmed, read back and undoable.** Calendar moves use the event's etag (`If-Match`), notify guests, verify by re-reading, and undo with a reverse patch. Late notes are Gmail drafts sent after an 8-second delay, so undo means nothing was sent. The code never deletes events or edits attendees (enforced by a test).
- **Wearer-only audio.** The glasses drop every frame the Even app tags `other`; if the host classifies any frame, `unknown` frames are dropped too. In the simulator and older hosts (no classification) hold-to-talk is the boundary. Raw audio and transcripts are never stored.
- **Quote-backed commitments.** A commitment is kept only if its quote appears in the transcript; the model proposes, code decides.
- **Consent ledger.** Every capture start/stop, decline, note saved/discarded, calendar move and Same Card lock is appended to a per-user SHA-256 hash chain (`GET /api/ledger` returns entries + `ok`). The table is append-only at the database level. It never stores note content.
- **Claude** (`claude-opus-5-5`, low effort, structured outputs, server-side refusal fallback) is used when `ANTHROPIC_API_KEY` is set; otherwise, and on any API error or refusal, a deterministic rules engine takes over.

## Not done / not verified
- Not run against a real Supabase project, real Google account, Groq or Claude (no keys in this environment). The Supabase store is type-checked and mirrors the tested in-memory store.
- Not tested on G2 hardware; `speakerRole` classification only happens on real glasses.
- Pending late-note sends live in process memory; a restart inside the 8-second window leaves the Gmail draft unsent.
