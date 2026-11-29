# DoraHacks submission: Recall

Copy each block into the matching field on dorahacks.io/hackathon/even-realities.

---

## Name

Recall

## Tagline (one line)

The people memory people agree to: your next meeting on Even G2, moved in one tap, and every note you save goes to the person it's about first.

## Tracks

- Main: **04 · AI Assistants & Work**
- Second: **01 · Messaging & News**
- Also for: **Best Telegram integration**

## Links

- GitHub: https://github.com/Antxnrx/recall
- Demo video: «paste the YouTube link»
- Live: https://recall.aexiz.in
- Telegram bot: https://t.me/RecallNextMovebot
- Glasses build: `recall.ehpk` (GitHub release)

---

## Description

### The problem

You meet someone, promise to send them something, and a week later you've lost both the promise and their name. Running late, you fumble with your phone to move the meeting. And the people you meet have no idea what smart glasses are keeping about them.

### Who it's for

People who meet a lot of people: founders, investors, BD and community leads at events like Token2049 or a Daos Hub demo day. Even's own buyers, professionals who live in their calendar.

### How it works

**On the G2 (read and write, one tap each)**
- **Before:** the next meeting from Google Calendar, then each person as a card: who they are, your last note, what you owe each other.
- **Running late:** tap Push 10 / Push 15. Recall moves the event in Google Calendar and notifies the guests, with a 5-second undo. Not the organiser? It messages the organiser instead.
- **After:** hold the touchpad and say a few words. Only your voice is kept, and a live meter shows the glasses hear you. Groq Whisper and `gpt-oss-120b` turn it into a note with the promises on both sides and their due dates. Tap to save.
- **Same Card:** one tap shares the agreed next steps; when both of you lock it, each gets a drafted follow-up.

**For the person across the table (the part memory tools leave out)**
- Scanning your QR shows a live page: "Mic off" or "Listening to Megh only". No app or account needed.
- **Please don't note me:** one tap, and the wearer's lens shows it at once. The server refuses any note for the next 2 minutes.
- **A receipt for every note:** if they connected with you, every note you save about them reaches their Telegram first, to approve, correct, or delete for good. "Who remembers me" shows everything anyone keeps about them, with "Forget me".
- A tamper-evident consent log records every capture, decline, save and lock, never the note content.

**On Telegram**
- QR connect is the consent, the Mini App is the vault (people by day, notes, promises, Same Cards), and you can share your card or a Same Card from any chat with @RecallNextMovebot. Everything runs on the official Bot API; Recall never asks for anyone's Telegram login.

No camera. Raw audio is never stored. Your calendar events are never deleted.

### Try it in 60 seconds

1. Open https://t.me/RecallNextMovebot and send `/qr`. Open the "Live status" link: that's what the person across the table sees.
2. Tap **Please don't note me** on that page.
3. Type `@RecallNextMovebot` in any chat and send your Recall card.
4. For the glasses: run the G2 app in the Even simulator against `https://recall.aexiz.in` (README → Run), send the code it shows to the bot, connect Google, and the lens shows your next meeting.

### Built with

Even Hub SDK, CLI and simulator · TypeScript · Hono on Node · grammY (Telegram bot) · React Mini App · Supabase (Postgres) · Google Calendar and Gmail APIs · Groq (Whisper, `gpt-oss-120b`) · Docker on Oracle Cloud behind Caddy and Cloudflare.

Tests: 86 backend, 47 G2 (including a check that every lens string uses only glyphs the G2 font can draw), 4 Mini App, CI on every push. Interpreter eval with Groq: 50/50 commands, 30/30 minute values, 10/10 people, commitment precision 1.00 and recall 1.00 (author-written set).

### What existed before Nov 23

Nothing of Recall: the first commit is on 25 Nov, and all code, docs and design were written during the hackathon. Open-source libraries and the listed APIs are used as-is (see the README).

---

## Feature requests for Even (optional, up to 5)

1. **Speaker tagging in the simulator.** `audioEvent.speakerRole` (wearer vs other person) only exists on hardware, so a wearer-only filter can't be tested before you have G2.
2. **A glanceable alert while another app is open.** A meeting starting in 10 minutes, or "someone asked you not to note them", can only be shown while our app is in front.
3. **More glyphs in the G2 font.** ✓ ✎ ✗ render as nothing; we fell back to ● ○ and words.
4. **Simple text emphasis in text containers** (bold, inverse or a larger size) for one key line such as LISTENING or an overdue promise.
5. **Keep WebView storage in the simulator between launches.** Every relaunch loses the paired device, which slows down testing.

---

## Demo video (≤ 3 min): shot list

Open on a write, then the other person's side, then the rest.

1. **0:00–0:25 Running late.** Lens shows NEXT · 8 min. Tap → Push 10 → confirm → "Moved · guests notified" with the undo bar. Cut to Google Calendar showing the new time. Tap undo once to show it.
2. **0:25–0:55 The note.** Open the person's card, hold, say one sentence with a promise each way. Show the live mic meter, then "SAVE ABOUT …?" with both promises. Tap save: "Saved · Anton gets a receipt".
3. **0:55–1:30 The other person's side.** On a phone: the receipt in Telegram, Edit in the Mini App, and the lens card now marked (edited). Then "Who remembers me".
4. **1:30–2:00 Please don't.** Scan the QR, the status page says "Listening to Megh only", tap Please don't note me, the lens shows "Anton asked: no notes · discarded".
5. **2:00–2:30 Same Card.** Lock on the lens, the other person locks from the link, both get the follow-up draft.
6. **2:30–2:50 Telegram anywhere.** `@RecallNextMovebot` in a chat → share the card.
7. **2:50–3:00** "No camera. Raw audio never stored. Recall: the people memory people agree to."
