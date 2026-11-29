# Recall

**The people memory people agree to.** A camera-free assistant for Even Realities G2 + Telegram that handles the moments around your meetings.

> Know who's next. Move it in a tap. Follow up before you forget.
> *One card. One tap. Then the lens goes dark.*

**Live:** [recall.aexiz.in](https://recall.aexiz.in) · Telegram bot [@RecallNextMovebot](https://t.me/RecallNextMovebot)

Built for the **Heads Up: Even Realities Hackathon** by TVM Ventures & Daos Hub
Nov 23–29, 2026 · $10,000 prize pool · online · Demo Day 3 Dec, Dubai (remote allowed)

---

## What it is

Recall is a two-surface product sharing one people graph.

**On your G2 glasses** — the moment layer.
- **Before a meeting:** the next meeting and its people, as player cards: who they are, your last note, what you owe them.
- **Running late:** tap **Push 10 · Push 15 · Send "10 late"**. Google Calendar moves the event and notifies guests, with a **5-second undo**. Not the organiser? Recall messages the organiser instead.
- **After a meeting:** hold the temple and say ten seconds about the person. **Recall only hears you** — frames the glasses tag as someone else's voice are dropped. Groq (Whisper, then `gpt-oss-120b`) turns it into a card update and captures your promises.

**On Telegram** — the people layer.
- **Connect at events:** people scan your Recall QR and start the bot. That's their consent; their card is created from their Telegram profile.
- **Ask-to-Remember receipts:** when you save a note about someone, they get a Telegram message showing exactly what you stored, with **Approve · Edit · Delete**. Delete really deletes.
- **Same Card:** after you meet, both of you see one shared "agreed next steps" card (you owe / they owe). Both tap **Lock**, and a drafted follow-up lands in each person's Telegram.
- **Share from any chat:** type @RecallNextMovebot in any Telegram chat to send your Recall card (connect, and check whether the mic is on) or a Same Card for the other person to lock.
- **The vault (Mini App):** everyone you've met as player cards, grouped into folders by day or event, searchable.

**For the person across the table** — the part memory tools leave out.
- **Glass Status:** scanning your Recall QR opens a live page: "mic off" or "listening to Megh only · 0:04". No app, no account.
- **Please don't:** one tap on that page and the wearer's lens shows "Sarah asked: no notes · discarded". The server refuses to save anything from that capture or the next 2 minutes.
- **Consent ledger:** every capture, decline, save, calendar move and lock is appended to a tamper-evident hash chain. It never stores note content.

No camera. No hidden notes. Raw audio never stored. Events never deleted.

---

## Why

- **Read and write, in one tap.** The judges score "read and write" first. Recall reads your next meeting and the people in it, and writes back: it moves the event in Google Calendar (guests notified, 5-second undo), files a note with the promises you made, and locks the next steps you both agreed.
- **The person across the table gets a say.** Plenty of tools remember people or catch promises for the wearer. Recall is built around the other person: a live "is the mic on?" page, a "please don't" the server enforces, a receipt for every note that they can approve, correct or delete for good, and "forget me". When we read all 263 entries on 29 Nov, we found none that gives the other person these controls.
- **It's Even's philosophy as a product:** camera-free, quiet, "the default has to be collect nothing". Raw audio is never stored, and only the wearer's voice is kept.
- **It's TVM's thesis as a product:** Telegram is the identity and the consent (scanning the QR is the opt-in), and it carries receipts, Same Cards, follow-ups, the Mini App and inline sharing from any chat. Recall never asks for anyone's Telegram login: everything runs on the official Bot API.

Full analysis in [docs/RESEARCH.md](docs/RESEARCH.md).

---

## Built

Everything runs end to end: the G2 app in Even's official simulator, the Telegram bot, the Mini App, and the backend — with no keys at all in demo mode. How to run, deploy and change it: **[DEVELOPING.md](DEVELOPING.md)**.

**On the lens** (`evenhub-simulator` 0.9.5, driven by `g2-app/scripts/demo-run.sh`)

| Running late | Confirm → undo | Wearer-only note | Card after the note | Someone said "please don't" |
|---|---|---|---|---|
| ![late](docs/screenshots/lens/04-late.png) | ![moved](docs/screenshots/lens/06-moved.png) | ![note](docs/screenshots/lens/09-note.png) | ![card](docs/screenshots/lens/11-card-after-note.png) | ![declined](docs/screenshots/lens/12-declined.png) |

**In Telegram** (Mini App, 390×844)

| Your people by day | Card: notes with consent, promises | Sarah's receipt: approve / correct / delete | Who remembers me | Same Card | QR → Glass Status |
|---|---|---|---|---|---|
| ![home](docs/screenshots/miniapp/01-home.png) | ![person](docs/screenshots/miniapp/03-person.png) | ![receipt](docs/screenshots/miniapp/04-receipt.png) | ![remembers](docs/screenshots/miniapp/06-who-remembers-me.png) | ![same card](docs/screenshots/miniapp/07-same-card.png) | ![status](docs/screenshots/miniapp/09-glass-status-page.png) |

**The consent loop, verified end to end:** a note dictated on the (simulated) glasses about Sarah → Sarah's Telegram gets the receipt (Approve · Edit · Delete) → she corrects it in the Mini App → Megh gets "Sarah corrected your note" → the lens card shows her corrected text marked *(edited)*.

| Check | Result |
|---|---|
| Backend (`cd backend && npm test`) | **86 passing**: decline window (every capture for 2 min, the declined one for good), time zone from the calendar, QR connect reuses the calendar card (no duplicate person); inline mode (share card, Same Card by name); Groq key rotation and fall-through, Groq interpreter (schema output, fallback to rules); late notes by Telegram to connected organisers (and undo); Same Card on the lens (reopen, lock, waiting, locked); locked cards become promises + reminders on both sides; Telegram photo + bio on connect, signed photo links; calendar move with etag + read-back + exact undo; late note held then sent or cancelled; organiser branch; quote-backed commitments; Glass Status + "please don't" blocks notes server-side; QR connect (both cards, today's folder, idempotent); receipts approve / edit / **hard delete** (nothing left anywhere) and only the subject can act; "who remembers me" + "forget me"; vault folders, merge, search, roles, promises; Same Card proposed → both lock → follow-ups with Share; T-10 and due-soon nudges sent once; bot commands and buttons (through grammY with a stubbed Telegram API); webhook secret; Telegram initData HMAC (tamper, wrong bot, stale); store contract (also runs against Supabase when given a project) |
| G2 (`cd g2-app && npm test`) | **47 passing**: every screen flow (incl. Same Card, live refresh while waiting), lens animation (mic level meter, working dots, undo bar), byte limits, SDK `validateEvenHubPageContainer`, wearer-only audio, and **every lens string uses only glyphs the G2 font draws** (✓ ✎ ✗ render as nothing — found in the simulator) |
| Mini App (`cd telegram-app && npm test`) | 4 passing + `tsc` + Vite build; driven in headless Chrome for the screenshots above |
| Interpreter eval (`npm run eval`) | Rules engine (no keys): 50/50 commands, 30/30 minute values, 10/10 people, commitment precision 1.00 / recall 1.00. Groq `gpt-oss-120b`: 50/50 commands, 30/30 minute values, 10/10 people, commitment precision 1.00 / recall 1.00, median 0.6 s per command and 0.8 s per note. Author-written set (not independent), scored by exact string match |
| Build | One Docker image (API + bot + Mini App); CI builds it and boots it. `evenhub pack` → `recall.ehpk` |
| Live (29 Nov, recall.aexiz.in, Supabase) | The G2 app in the simulator against the live server, with a real Google Calendar and real speech through the simulator microphone: pairing by Telegram, Google sign-in, the next meeting on the lens, **the event moved in Google Calendar and moved back by undo**, notes about a guest with promises and due dates, the receipt sent to them on Telegram, "please don't" from the live status page blocking notes for 2 minutes, Same Card locked on the lens and by the other person through the link, follow-up drafts to both, inline sharing from any chat. Data in Supabase survives restarts |
| Not yet verified | G2 hardware (only the simulator); `speakerRole` tagging, which only real glasses provide |

## Tracks

| Track | Integration |
|---|---|
| **04 · AI Assistants & Work (primary)** | Google Calendar (write with undo), Groq `gpt-oss-120b` (intent, extraction, drafts), Groq Whisper |
| **01 · Messaging & News (secondary)** | Telegram bot + Mini App as the people vault, consent receipts and follow-ups |
| **Special: Best Telegram Integration** | $1,000 — eligible |

---

## Docs

| Document | Contents |
|---|---|
| [PRD](docs/PRD.md) | Vision, problem, personas, every feature with acceptance criteria, user stories, NFRs, scope, metrics |
| [TRD](docs/TRD.md) | Architecture, stack, G2 app + SDK usage, screens, Telegram bot + Mini App, backend API, voice pipeline, Google integration, schema + migration from v1, tests, env, risks |
| [BRD](docs/BRD.md) | Opportunity, problem, positioning, differentiators, hackathon strategy, judging alignment, stakeholder view, moat, business model, roadmap |
| [MILESTONES](docs/MILESTONES.md) | Living tracker: owners, go/no-go gates, day-by-day plan, cut order |
| [RESEARCH](docs/RESEARCH.md) | Hackathon, Even Realities, G2, Even Hub SDK, competition, market, platforms, prior art for every feature, grants, past winners, scorecards, sources |

---

## Judging criteria → evidence

| Criterion | Weight | Where to see it |
|---|---|---|
| Usefulness on G2 | 30% | The three moments around a meeting: who's next, running late, the note after. Lens screenshots above |
| Read and write | 25% | One tap moves the event in Google Calendar (guests notified, undo); one tap saves a note; one tap locks a Same Card. Each is previewed first |
| Technical execution | 20% | 86 backend + 47 G2 + 4 Mini App tests, CI, interpreter eval, live server on Supabase, the live simulator run above |
| UX for display and voice | 15% | One card per screen, every string within the G2 font and byte limits, live mic meter, hold-to-talk with only your voice kept |
| Business potential and safety | 10% | No camera, raw audio never stored, receipts with hard delete, "please don't" enforced by the server, consent ledger, privacy policy at [recall.aexiz.in/privacy](https://recall.aexiz.in/privacy) |

---

## What existed before Nov 23

Nothing of Recall. The first commit is on 25 Nov 2026, and all of the code, docs and design were written during the hackathon (25–29 Nov).

Used as-is: the Even Hub SDK, CLI and simulator; open-source libraries (Hono, grammY, supabase-js, zod, chrono-node, React, React Router, @twa-dev/sdk, qrcode, Vite, Vitest, the Geist font under the OFL); and the APIs of Telegram (Bot API, Mini Apps), Google Calendar and Gmail, Groq (Whisper and `gpt-oss-120b`) and Supabase.

---

## What changed from v1 (25 Nov) and why

| v1 idea | v2 decision | Why |
|---|---|---|
| IMU head-direction zones ("face someone, their card surfaces") | **Cut** — cards follow the calendar and voice instead | Gyro yaw drifts with no correction, people move, and the simulator returns no IMU data |
| Telegram contact sync + last 50 DMs | **Cut** — people join by scanning your QR | The Bot API can't read contacts or DMs; user-account (MTProto) access risks bans |
| Build cards live from ambient audio of the other person | **Replaced** by "only hears you" + consent receipts | Recording bystanders is what Even's CEO campaigns against; Even already ships Conversate |
| App runs in the background | **Cut** | Even Hub apps are foreground-only |
| Merge animation | **Stretch** (merge logic later) | Time |
| Track 01 primary | **Track 04 primary + 01 + Best Telegram** | Moving a meeting and drafting follow-ups are Track 04's brief; Telegram carries the people side |
| **Kept:** Telegram bot + Mini App vault, player cards, role badges, folders by event, Hono + Supabase + Groq, Anton/Megh workstream split | | |

---

## Submission requirements

- GitHub repo: this repo (README with setup, criteria → evidence table, screenshots, video transcript)
- Demo video ≤ 3 min (simulator), opening on a write
- Short description: problem, who it's for, how it works, tracks
- Up to 5 feature requests for Even; packaged `.ehpk`
- Submission text: [docs/SUBMISSION.md](docs/SUBMISSION.md)

**Deadline: 29 Nov 23:59 Dubai = 30 Nov 01:29 IST. Submit by 22:00 IST on 29 Nov.**
