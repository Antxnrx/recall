# Product Requirements Document — Recall

**Version:** 2.0
**Date:** November 26, 2026
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)
**Authors:** Anton Raj Singh, Megh Vyas

---

## 1. Vision

Recall turns your Even Realities G2 into the assistant for the moments around your meetings — and turns your Telegram into a people memory that the people in it can see and trust.

**One line:** Know who's next, move it in a tap, follow up before you forget — and let everyone you remember see what you remember.

**Design principles**
1. **One card. One tap. Then the lens goes dark.** Never more than one card; dim after every action.
2. **Act, don't just show.** Every loop ends in a real write: a calendar change, a receipt, a locked card, a follow-up.
3. **Consent by construction.** Recall only hears the wearer; people join by choice; they can see, correct and delete what's stored about them.
4. **Never destructive.** Preview every write, undo every write, never delete events.

---

## 2. Problem

### 2.1 The meeting-moment problem
Back-to-back meetings mean running late, walking in unprepared, and forgetting what you promised. Fixing any of it means pulling out a phone at the worst moment — walking, mid-conversation, in transit.

### 2.2 The forgetting problem
We meet dozens of people at events and meetings. Within 72 hours most of the context is gone. The promises we made ("I'll send you the deck Friday") are the first thing to go.

### 2.3 The trust problem
Every "people memory" product so far stores notes about people who never agreed and can never see them — or records them outright. That's exactly why smart glasses face backlash: Meta's camera glasses face a US class action and German consumer-group action, and its face-recognition plans drew public criticism. Even Realities' CEO has called for a temporary ban on camera glasses.

### 2.4 What doesn't exist
No product today:
- lets you move a meeting from your glasses with one tap, notify the guests, and undo;
- captures only the wearer's own words, dropping everyone else's voice;
- shows the people you remember exactly what you stored about them, and lets them correct or delete it;
- gives two people the same "agreed next steps" card that both lock.

---

## 3. Solution overview

### Surface 1: G2 Even Hub app (the moment layer)
- Next-meeting card and attendee player cards
- Running late: Push 10 / Push 15 / Send "10 late" → confirm → Calendar update → 5-second undo
- Hold-to-talk notes, wearer's voice only → card update + promises
- Same Card on the lens: you owe / they owe → tap to lock

### Surface 2: Telegram bot + Mini App (the people layer)
- Pairing and Google sign-in hub
- QR connect (consent)
- Ask-to-Remember receipts with Approve / Edit / Delete
- Same Card for the other person; follow-up drafts for both
- The vault: player cards in folders by day or event, search, rename
- T-10 nudge to open Recall before a meeting

---

## 4. Personas

### 4.1 The back-to-back founder (primary)
**Who:** Founder at a conference week (e.g. Daos Week, Dubai), 8–12 meetings a day.
**Pain:** Always late; forgets who's who and what was promised.
**Moment:** Leaving a meeting that overran; next one in 3 minutes, 10 minutes' walk.
**How Recall helps:** Glance → Push 15 → guests notified. Swipe → "Sarah · LayerZero · you owe: audit report".

### 4.2 The investor / judge
**Who:** VC partner or judge meeting 20–50 founders in a day.
**Pain:** Founders blur together; follow-ups slip; running over cascades.
**How Recall helps:** Dictate 10 seconds after each pitch; the founder gets a receipt and confirms; both lock next steps; follow-ups go out.

### 4.3 The person being remembered
**Who:** Anyone who meets a Recall user.
**Pain:** Wondering what's being noted about them — especially by someone wearing glasses.
**How Recall helps:** They chose to connect by scanning a QR; they see every note about them; they can fix or delete it.

---

## 5. Feature requirements

Priority: **P0** must be real for submission · **P1** the differentiators · **P2** polish · **S** stretch.

### 5.1 Accounts and pairing

#### F-01 (P0): Pair glasses ↔ Telegram
- First launch: the lens shows a 6-character code and "Send it to @recallg2_bot".
- User sends `/pair CODE` to the bot → glasses device linked to the Telegram account.
- **Acceptance:** under 60 s; the lens switches to idle automatically (polling).

#### F-02 (P0): Connect Google Calendar
- After pairing, the bot replies with a **Connect Google Calendar** button that opens OAuth in the system browser (Google blocks sign-in inside the Even WebView).
- Scopes: `calendar.events`, `gmail.compose`. Tokens encrypted server-side only.
- **Acceptance:** no token or API key in the G2 bundle.

### 5.2 Running late (P0)

#### F-10: Next-meeting card
- Next event within 60 min: title, minutes left, attendee count; countdown updates in place (no flicker).
- Quiet when nothing is coming up.

#### F-11: Smart defaults
- Tap → **Push 10 → 15:10 · Push 15 → 15:15 · Send "10 late"**.

#### F-12: Free speech (P1)
- Long press: "move it to tomorrow at ten" / "tell them I'm twenty late" → Groq → Claude strict JSON → deterministic time parser.
- Ambiguous → clarification card, never a silent guess.

#### F-13: Confirm
- Every write shows a confirm card. Tap confirms; double tap cancels.

#### F-14: Organiser-aware
- Organiser: `events.patch` + `sendUpdates=all`.
- Not organiser: a note to the organiser (Gmail, or Telegram if they're connected — built). Event untouched.

#### F-15: Undo
- `MOVED → 15:15 · guests notified · UNDO (5)`; tap within 5 s → reverse patch.

#### F-16: Never destructive
- No event deletion, declining or attendee changes anywhere in the code.

### 5.3 Attendee cards (P0)

#### F-20: Player cards for the next meeting
- Swipe down from the next-meeting card through attendees: name, company/role badge, "met at", last note, open promises ("you owe: audit report", "they owe: intro to Raj").
- Matched from the vault by email or Telegram handle; unknown attendees show "No notes yet".

### 5.4 Only-hears-you notes (P0)

#### F-30: Hold to dictate
- Long press on a card or the idle screen → mic on (`audioControl`) → release → stop. Cap 15 s.

#### F-31: Wearer-only filter
- On hardware, drop every audio frame whose `speakerRole` is `other` **or `unknown`** before it is sent (fails closed). In the simulator (where role is `unknown`), hold-to-talk is the boundary and a clearly labelled dev toggle simulates roles.

#### F-32: Extraction
- Groq Whisper → Claude extracts `{ person, company, role_badge, topics[], commitments: [{ who: "me"|"them", what, due? }] }`.
- Confirm card on the lens: tap save, double tap discard.
- Raw audio never stored; transcript discarded after extraction.

### 5.5 Connect (P1)

#### F-40: QR connect
- Your QR (in the Mini App) opens `t.me/recallg2_bot?start=<code>`.
- When someone taps **Start**, they have chosen to connect. The bot reads their name, @username, photo and bio, creates their card in your vault (and yours in theirs, if they're a Recall user), and files it in today's folder.

### 5.6 Ask-to-Remember receipts (P1 — headline)

#### F-50: Receipt on save
- When a note about a connected person is saved, the bot sends them: "Megh saved a note about you: *LayerZero PM · ships in March · Megh owes you the audit report (Fri)*" with **Approve · Edit · Delete**.
- People who never connected get no receipt and can only exist as calendar names (no notes stored beyond the meeting title) — Recall never stores notes about people who can't see them (configurable for the demo, default on).

#### F-51: Edit and delete
- **Edit** opens the Mini App on that note; their correction replaces the text and the owner sees "edited by Sarah".
- **Delete** removes the note for real (hard delete, no shadow copy); the owner's card shows "removed at Sarah's request".

#### F-52: Status on the lens
- Card notes show ● approved · (edited) · ○ pending. (The G2 font has no ✓ or ✎ — checked in the simulator.)

### 5.7 Same Card (P1 — headline)

#### F-60: Shared next steps
- After a meeting with a connected person, Recall proposes one shared card from both sides' captured commitments: **You owe** / **They owe**.
- Shown on your lens and in their Telegram (Mini App view, or their lens if they wear G2).

#### F-61: Lock
- Each side taps **Lock**. When both have locked: the card is frozen, and Claude drafts a follow-up for each person, delivered to their own Telegram with a **Share** button so they send it as themselves.

#### F-62: Reminders
- Locked items with due dates get a Telegram reminder to the owner of the item.

### 5.8 Vault (P2)

#### F-70: Folders
- Auto-created by day; long press to rename ("ETHIndia 2026"). Merge is stretch.

#### F-71: Player cards
- Grid of cards; filter by role badge (Builder · Trader · Creator · Investor · Protocol · Other).

#### F-72: Card detail
- Bottom sheet: profile, where you met, notes timeline with consent status, open promises, "Open in Telegram".

#### F-73: Search
- Instant search across names, companies, topics, notes.

### 5.9 Nudges (P2)

#### F-80: T-10 nudge
- Ten minutes before a meeting the bot sends "Design review in 10 min · open Recall" (may mirror to the lens as an Even notification; best-effort).

### 5.10 Stretch (S)
- **Pit crew:** a teammate sends cue cards to your lens via the bot during a meeting or pitch; tap to acknowledge; sender sees ✓.
- **"Met ✓" on TON testnet:** opt-in, hash-only mutual record created when both sides confirm a connection; chain logic in the Mini App/backend only.
- **Folder merge** with unified profiles.
- **Wrap-up on glasses off:** `isWearing` → wrap-up card next time the app opens.
- **Nod / shake** as an alternative to tap / double tap (never the only path).

### 5.11 For the person across the table (P1 — built in `megh's`)

#### F-90: Glass Status
- The wearer's QR (and status link) opens a public page showing live capture state: "Mic off", "Listening to <wearer> only", "Processing". Updates live (server-sent events). No account needed.
- States come from the glasses: `listening` on hold, `processing` on release, `off` when done or cancelled.
- **Acceptance:** state changes reach the page within ~1 s; the page never shows note content.

#### F-91: Please don't
- One button on the status page (optional first name). The wearer's lens shows "<name> asked: no notes · discarded" within ~2 s (polled while listening).
- Server-side: no note can be proposed or confirmed from the active capture or any capture in the next 2 minutes.
- **Acceptance:** a decline during capture stops the mic and nothing is uploaded; a decline after a note was proposed blocks its confirmation.

#### F-92: Consent ledger
- Per-user, append-only, SHA-256 hash-chained log of capture start/stop, declines, notes saved/discarded (IDs only), calendar moves/undos and Same Card locks. Append-only enforced by a database trigger.
- **Acceptance:** `GET /api/ledger` returns the chain and `ok: true`; editing or deleting any entry breaks verification.

#### F-93: One-person judge path
- A signed link lets "the other person" open and lock a Same Card in a browser without a Telegram account.

---

## 6. User stories

| ID | As a… | I want to… | So that… |
|---|---|---|---|
| US-01 | founder walking between meetings | push my next meeting 15 min with one tap | nobody waits and I don't touch my phone |
| US-02 | attendee, not organiser | tell the organiser I'm late in one tap | I'm polite without moving their event |
| US-03 | anyone who mis-tapped | undo in 5 seconds | a wrong tap is harmless |
| US-04 | meeting-goer | see who I'm about to meet and what I owe them | I walk in prepared |
| US-05 | meeting-goer | dictate a note that captures only my voice | I never record someone without consent |
| US-06 | person being remembered | see and correct what's saved about me | I can trust people who use Recall |
| US-07 | both people in a meeting | lock the same next-steps card | we leave with the same commitments |
| US-08 | event attendee | connect by scanning a QR | I choose who remembers me |
| US-09 | Telegram user | browse everyone I met by event | my network is organised by experience |
| US-10 | judge | run Recall with no keys | I can verify it works |

---

## 7. Non-functional requirements

- **Latency:** tap → confirm < 300 ms; confirm → Calendar updated < 2 s median; voice release → proposed card < 4 s median; receipt delivered < 5 s after save.
- **Display:** 576×288 monochrome; list items ≤ 63 bytes; pages ≤ ~400 chars; brightness 0–4 hierarchy; no box-drawing frames (font isn't monospaced).
- **Privacy:** wearer-only audio on hardware; no raw audio or transcripts stored; consent status on every note; hard deletes; no voiceprints.
- **Security:** no secrets in clients; Telegram `initData` HMAC on every Mini App call; device tokens hashed; Google tokens encrypted.
- **Reliability:** idempotent write endpoints keyed by action ID; no half-done writes.
- **Store-readiness:** root double tap → system exit; works with phone locked; alive after 2 min idle; every permission used.

---

## 8. Out of scope (v1)

- Camera, face recognition, any identification of people from sensors
- Recording or transcribing anyone but the wearer
- Reading Telegram contacts or DMs (user-account APIs)
- Background execution / background geofencing
- Deleting or creating calendar events; changing attendees
- Payments (roadmap only)

---

## 9. Success metrics

**Hackathon**
- Finalist (top 10 of ~71); target Track 04 1st or the Grand Prize; eligible for Best Telegram
- README evidence: intent accuracy (50 utterances), extraction accuracy, latency medians, "0 events deleted", receipts delivered/acted on in the demo

**Product (post-hackathon)**
- Published on Even Hub (productivity) in December
- ≥ 40% of receipts acted on (approve/edit) — trust signal
- ≥ 3 writes per active user per week
- Undo rate < 2%
