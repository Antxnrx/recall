# Developing, running and deploying Recall

Three packages, one server:

| Package | What | Tests |
|---|---|---|
| `backend/` | Hono API + Telegram bot (grammY) + nudges; serves the Mini App at `/app/` and the public pages `/s/…`, `/l/…`, `/p/…` | `npm test` (75) |
| `g2-app/` | Even Hub app for G2 (Vite + TS + SDK 0.0.16), packs to `recall.ehpk` | `npm test` (46) |
| `telegram-app/` | Telegram Mini App (React) | `npm test` (4) + build |

Production is **one Docker image** (`Dockerfile` at the repo root): API, bot (webhook) and Mini App on one https origin.

---

## Run everything locally (no keys)

```bash
# 1. Backend in demo mode: fake calendar, fake mail, bot off (messages go to /demo/outbox), seeded people
cd backend && npm install && npm run demo                        # http://localhost:3000

# 2. Mini App (built once; the backend serves it at /app/)
cd telegram-app && npm install && npm run build                 # then open http://localhost:3000/app/
#    Outside Telegram the app signs in as a demo user: /app/?demo=1 (Megh) or /app/?demo=2 (Sarah)
#    Live-reload instead: npm run dev → http://localhost:5174/app/ (proxies /api to :3000)

# 3. Glasses app + Even simulator
cd g2-app && npm install
VITE_API_BASE=http://localhost:3000 \
VITE_DEMO_TRANSCRIPTS="Sarah from LayerZero. They ship in March. I'll send her the audit report by Friday. She will intro me to Raj." \
npm run dev                                                      # http://localhost:5173
npx -p @evenrealities/evenhub-simulator evenhub-simulator http://localhost:5173 --automation-port 9898

# 4. Scripted walkthrough (pairs automatically, screenshots every step)
cd g2-app && ./scripts/demo-run.sh demo-shots
```

**The demo world** (`backend/src/services/demoSeed.ts`): Megh (Telegram id 1) has 6 people in two days ("Daos Hub demo day", "Token2049 Dubai") and a locked Same Card with Priya. **Sarah K** — a guest in the seeded "Design review" — is a second Recall user (id 2) who connected by QR, so:

1. Dictate a note about Sarah on the lens and save it → the lens says "Saved · Sarah gets a receipt".
2. `curl localhost:3000/demo/outbox` shows the receipt the bot would send her (Approve · Edit · Delete).
3. Open `/app/?demo=2#/receipt/<id>` → correct or delete it as Sarah. Megh gets "Sarah corrected your note"; within 30 s the lens card shows her text marked *(edited)*.
4. `/app/?demo=2#/remembers-me` → everything Megh keeps about Sarah, with **Forget me**.

Demo-only routes (never mounted in production): `POST /demo/claim {code}`, `GET /demo/pending-code`, `GET /demo/outbox`.

---

## Deploy

### 1. Accounts and keys (you)

| What | Where | Goes in |
|---|---|---|
| Telegram bot | [@BotFather](https://t.me/BotFather) → `/newbot` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` |
| Webhook secret | `openssl rand -hex 32` | `TELEGRAM_WEBHOOK_SECRET` |
| Server secrets | `openssl rand -hex 32` ×3 | `TOKEN_ENC_KEY`, `LINK_SECRET`, `INTERNAL_SECRET` |
| Supabase project | supabase.com → SQL editor: run `backend/supabase/migrations/000_base.sql`, `002_recall_v2.sql`, `003_recall_v3.sql`, `004_profiles.sql` in order | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (service role) |
| Google OAuth | Cloud console → APIs: Calendar + Gmail → OAuth consent screen (**Testing**, add your test users) → Web client, redirect `https://<host>/oauth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Speech-to-text | console.groq.com | `GROQ_API_KEY` |
| Interpreter | Uses the same Groq keys (`GROQ_LLM_MODEL`, default `openai/gpt-oss-120b`). Optional: console.anthropic.com | `ANTHROPIC_API_KEY` switches it to Claude |

All variables: `backend/.env.example`. Never commit `.env`.

### 2. Ship the image

Any always-on host with https (Railway, Fly.io, Render paid). From the repo root:

```bash
docker build -t recall .
docker run -p 3000:3000 --env-file backend/.env recall
```

Set `PUBLIC_BASE_URL=https://<your-host>`. On boot the server:
- registers the webhook `https://<host>/api/telegram/webhook` (checked with `TELEGRAM_WEBHOOK_SECRET`),
- sets the bot's commands and its menu button to the Mini App (`https://<host>/app/`),
- starts the once-a-minute nudges.

Without `TELEGRAM_WEBHOOK_SECRET` (or on http) it uses long polling instead — handy locally with a real bot token.

### 3. Verify the database layer against your Supabase project

```bash
cd backend && TEST_SUPABASE_URL=… TEST_SUPABASE_SERVICE_KEY=… npx vitest run store.contract
```

Runs the same store contract the in-memory store passes, against Supabase (it writes test rows: use a throwaway project or delete them after).

### 4. Glasses

Put the server origin in `g2-app/app.json` → `permissions[0].whitelist`, build with `VITE_API_BASE=https://<host>`, then `npm run pack` → `recall.ehpk`. Sideload via the Even Hub developer portal.

### 5. BotFather polish (optional)
`/setdescription`, `/setabouttext`, `/setuserpic`. The menu button and commands are set by the server.

---

## How the pieces talk

```
G2 glasses ──Bearer device token──▶ /api/*            (pair, next, late, voice, notes, capture)
Telegram   ──webhook + secret─────▶ /api/telegram/webhook   (bot: /start, /pair, connect, receipts, locks, done)
Mini App   ──signed initData──────▶ /api/app/*         (vault, receipts, same cards, who remembers me)
Anyone     ─────────────────────▶ /s/:token  /l/:token (Glass Status + please don't; Same Card web link)
Mini App   <img> ─────────────────▶ /p/:id.:sig        (stored Telegram profile photos, signed links)
Google     ──OAuth callback───────▶ /oauth/google/*
```

Backend events (`backend/src/services/events.ts`) → Telegram messages (`backend/src/bot/notify.ts`): Google connected, someone connected with you, "please don't", Same Card proposed / locked (follow-ups with **Share**). Receipts are sent inline when a note is saved (`services/receipts.ts`), so the lens can say "Sarah gets a receipt".

### Bot

| Input | Does |
|---|---|
| `/start` | Welcome + Open Recall |
| `/start c_<code>` (from someone's QR) | Connect: both people get each other's card, filed in today's folder; future notes about either go out as receipts |
| `/pair CODE` or just `CODE` | Pair glasses → **Connect Google Calendar** button |
| `/google`, `/qr`, `/help` | Connect Google, your QR links, help |
| `@RecallNextMovebot` in any chat (inline mode) | Share your Recall card (Connect + "Is the mic on?" buttons) or a Same Card you made ("Open and lock" link) into any chat. Also from the Mini App: **Send my card in a chat** (My QR) and **Send to … in Telegram** (Same Card). Needs `/setinline` in @BotFather |
| Receipt buttons | ✓ Approve · ✎ Edit (opens Mini App) · 🗑 Delete → "Yes, delete it for good" (hard delete) |
| 🔒 Lock | Lock a Same Card from chat |
| ✓ Done | Mark a promise done from its reminder |

---

## Mini App API (the contract for restyling the UI)

The UI can be redesigned freely; keep these calls. Types: `telegram-app/src/types.ts`. Client: `telegram-app/src/lib/api.ts` (sends `x-telegram-init-data`).

| Call | Returns |
|---|---|
| `GET /api/app/me` | name, Google status + connect URL, `status_url` (what the QR encodes), `connect_url`, ledger check |
| `GET /api/app/folders` · `PATCH /api/app/folders/:id {name}` · `POST /api/app/folders/merge {folder_ids, name}` | days with people (`Person` cards) |
| `GET /api/app/people?q=` · `GET /api/app/people/:id` · `PATCH /api/app/people/:id {role_badge}` | cards; detail with notes (+ consent status), promises, removed count |
| `PATCH /api/app/commitments/:id {status}` | mark a promise done / open |
| `POST /api/app/people/:id/same-card` · `GET /api/app/same-cards[/:id]` · `POST /api/app/same-cards/:id/lock` | Same Card, from the viewer's side |
| `GET /api/app/receipts/:id` · `POST …/approve` · `POST …/edit {content}` · `POST …/delete` | the subject's receipt view and actions |
| `GET /api/app/remembers-me` · `POST /api/app/remembers-me/:personId/forget` | what others keep about you; forget me |
| `GET /api/app/ledger` | your consent log + chain check |

Deep links the bot opens: `/app/#/receipt/<id>`, `/app/#/same-card/<id>`, `/app/#/remembers-me`, `/app/#/me`.

---

## Behaviour worth knowing

- **Writes are staged, confirmed, read back and undoable.** Calendar moves use the event's etag, notify guests, verify by re-reading, and undo with a reverse patch. Late notes are Gmail drafts sent after 8 s, so undo means nothing was sent. The code never deletes events or edits attendees (enforced by a test).
- **Wearer-only audio.** Frames the Even app tags `other` are dropped on the phone; if the host classifies any frame, `unknown` frames are dropped too. Raw audio and transcripts are never stored.
- **Quote-backed commitments.** A promise is kept only if its quote appears in what the wearer said.
- **Same Card on the lens:** on an attendee card with promises, tap → the shared card ("You: … / Sarah: …"); tap again to lock; 2× tap back. Reopening shows the same open card. When both lock, every item becomes a promise in its owner's own vault, so due-date reminders reach the other person too.
- **Late notes:** organiser / guests who connected with you on Recall get the note on Telegram from the bot; everyone else by Gmail. Both wait out the undo window.
- **Photo and bio:** when two people connect, the bot reads each one's Telegram photo and bio (as their privacy settings allow). The photo is stored and served from a signed `/p/` link, so the bot token never reaches a client.
- **Notes about people who never connected stay private** to the wearer (🔒 in the app). Once someone connects, every new note about them goes to them first.
- **Receipts:** delete is a hard delete (note + its promises); the owner only sees "removed at their request" as a count. **Forget me** does that for everything one person keeps about you and unlinks the card.
- **Consent ledger:** capture start/stop, declines, notes saved/discarded, receipts sent/approved/edited/deleted, connects, forget-me, calendar moves and Same Card locks go into a per-user SHA-256 hash chain (append-only in SQL). It never stores note content.
- **Lens glyphs:** the G2 font draws `● ○ ★ ◆ ■ → ▶ · … • ↓ ↑ ×` but not `✓ ✎ ✗`; a test keeps every lens string inside the safe set. Consent on the lens: `●` approved, `○` waiting, `(edited)`.
- **Interpreter:** Groq (`openai/gpt-oss-120b`, strict JSON schema output, validated with zod) over the same key pool as speech-to-text. Claude (`claude-opus-5-5`) instead when `ANTHROPIC_API_KEY` is set. On any error, refusal or schema mismatch, and with no keys at all, the deterministic rules engine. Commitments are kept only when their quote is verbatim in the transcript, whichever model produced them.
- **Groq keys:** `GROQ_API_KEY` takes several keys, comma-separated. Calls rotate one key per request; a 401/403/429/5xx falls through to the next key (`backend/src/providers/groq.ts`).

## Known limits
- Run live on 29 Nov against the real Telegram bot, a Google account and Groq (pairing, Google sign-in, Calendar read, a spoken note through `/api/voice`, the Mini App). Not yet against Supabase: without `SUPABASE_URL` the server uses the in-memory store, so a restart loses everything. The Supabase store has a contract test you can point at your project.
- Not tested on G2 hardware; `speakerRole` classification only happens on real glasses.
- Nudge de-duplication and pending late-note sends live in process memory: a restart can repeat a nudge or leave an 8-second-old Gmail draft unsent. Run one instance.
- The lens refreshes meeting data every 30 s, so a receipt decision shows up on the card within 30 s.
