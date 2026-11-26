# Business Requirements Document — Recall

**Version:** 2.0
**Date:** November 26, 2026
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)
**Authors:** Anton Raj Singh, Megh Vyas

---

## 1. Executive summary

Recall is a camera-free assistant for Even Realities G2 and Telegram that handles the moments around meetings — and the first people memory the remembered can see into. On the glasses: who you're about to meet, one-tap "running late" that really moves the meeting (with undo), and notes that capture only the wearer's voice. On Telegram: consent-based connect, receipts that let people approve, edit or delete what's stored about them, a shared "next steps" card both sides lock, and a vault of everyone you've met.

It scores highly with every stakeholder in the room: Even (its privacy philosophy as a product), TVM Ventures (a Telegram-native consent graph), Daos Hub's networking crowd (their own week), and the judging rubric (estimated 93/100 if executed with proof).

---

## 2. The opportunity

### 2.1 The smart-glasses moment
- IDC: ~**13M smart glasses in 2026**, ~25M (~$7.5B) by 2030; Meta 68.7% of Q2 2026 shipments.
- Counterpoint H1 2026: AI glasses **+263%** YoY; display segment **+449%**; Rokid 41%, Meta 37%, **Even Realities 11% (#3)**.
- Owners' top benefits (S&P Global, Q3 2026): **productivity 44%**, **memory support 20%**.

### 2.2 Even Realities
- $150M at ~$1B (Jul 2026), profitable; buyers mostly professionals 30–50, a third executives.
- Camera-free by conviction; CEO's open letter calls for a temporary ban on camera glasses; "the default has to be collect nothing".
- Even Hub: **891 apps, 555 creators** (25 Nov 2026) — the only open, populated display-glasses store; free-only.

### 2.3 The camera backlash is an opening
- Meta: US class action over contractors reviewing intimate footage; Senate inquiry; German consumer federation (vzbv) action filed 24–25 Nov 2026; face-recognition plans criticised.
- Every one of those is camera- or consent-driven. A **consent-first** people memory on **camera-free** glasses is the opposite position.

### 2.4 Telegram as the distribution and identity layer
- ~1B monthly users; Mini Apps are where Telegram users already transact and work.
- The Bot API makes consent explicit: a bot can only talk to people who chose to start it.
- TVM Ventures' stated arc: Payments (TON) → Communications (**Telegram Mini Apps**) → Authorization.

---

## 3. Problem statement

### 3.1 The meeting-moment problem
Lateness, walking in unprepared, forgotten promises — all fixable only by pulling out a phone at the wrong moment.

### 3.2 The relationship problem
People meet 30–80 people per event and retain little within 72 hours. Weak ties go cold; promises slip.

### 3.3 The trust problem
Every memory tool stores notes about people who never agreed and can never see them; ambient recorders capture bystanders. That's what makes smart glasses socially toxic.

### 3.4 Why existing solutions fail

| Product | Acts on calendar | People memory | Remembered person can see/edit | Captures only wearer | Display glasses |
|---|---|---|---|---|---|
| **Recall** | **Yes, with undo** | **Yes** | **Yes (receipts)** | **Yes (hardware)** | **G2** |
| Even Dashboard / 15+ Hub calendar apps | No (read-only) | No | — | — | G2 |
| Glance Brief, Nod (hackathon) | No (read-only) | No | — | — | G2 |
| Clay, Dex, Folk, Monica, Covve | No | Yes | No | — | No |
| Limitless, Omi, Plaud | No | Transcripts | No | Partly (Limitless consent mode; discontinued) | No display |
| Bee (Amazon) | No | Yes | No | Focuses on wearer (voiceprint) | No display |
| Meta Ray-Ban / Display | No calendar actions found | Face-recognition plans (criticised) | No | No | Display model only |
| Cue (LA Hacks 2026, G2) | No | Say a name → cards | No | — | G2 |

---

## 4. Solution positioning

### 4.1 Positioning statement
For professionals who live in back-to-back meetings and events, **Recall** is the assistant on your glasses that moves your meetings, shows you who's next, and captures what you promised — and the first people memory the people in it can see, correct and delete. Unlike calendar widgets it acts; unlike recorders and CRMs it's built on consent.

### 4.2 The three differentiators

**1. It acts, safely.** One tap moves the meeting and tells everyone; preview, confirm, 5-second undo; never deletes. Organiser-aware.

**2. It only hears you.** Hold-to-talk, and on hardware every frame the glasses tag as someone else's voice is dropped before anything is sent. No voiceprints. No bystander transcripts.

**3. The remembered are in the loop.** Ask-to-Remember receipts (approve · edit · delete) and the Same Card both sides lock turn a private dossier into a shared, trusted record — and turn every meeting into a two-sided Telegram touchpoint.

---

## 5. Hackathon strategy

### 5.1 Track eligibility
| Track | Integration | Role |
|---|---|---|
| **04 · AI Assistants & Work** | Google Calendar writes + Claude + Groq; brief asks for "move a meeting by voice" | **Primary** (~10 entries) |
| 01 · Messaging & News | Telegram bot + Mini App vault, receipts, follow-ups | Secondary |
| Best Telegram Integration | Telegram is identity, consent, delivery and vault | Eligible ($1,000) |

### 5.2 Prize ceiling
A project wins at most one cash prize: Grand Prize $2,000 + 2 G2 · Track 1st $1,250 + G2 · Track 2nd $375 · Best Telegram $1,000.

### 5.3 Judging criteria alignment
| Criterion | Weight | Score | Why |
|---|---|---|---|
| Usefulness on G2 | 30% | 5 | Daily meetings + the people in them |
| Read and write (judged first) | 25% | 5 | Calendar move, receipt actions, Same Card lock + follow-up — one tap each |
| Technical execution | 20% | 4 | Real Google + Telegram integrations, tests, evals |
| UX for display and voice | 15% | 4 | One card, quiet lens, short phrases |
| Business potential and safety | 10% | 5 | Consent by construction; two-sided growth |
| **Total** | | **93** | ≈95 with proof · ≈59 mocked |

### 5.4 The demo moment (≤ 3 min, opens on a write)
1. **0:00–0:10** — Founder at Daos Week, phone in pocket, already late.
2. **0:10–0:35** — Push 15 → Google Calendar moves live, guests notified → Undo shown once → lens goes dark.
3. **0:35–0:55** — Attendee card: "Sarah · LayerZero · you owe: audit report".
4. **0:55–1:15** — Sarah scans Recall's QR → her card appears.
5. **1:15–1:40** — Megh holds the temple and dictates. Only his voice is captured.
6. **1:40–2:05** — **Sarah's phone gets the receipt; she edits one line.**
7. **2:05–2:30** — **Both views show the Same Card → both Lock → follow-ups land in Telegram.**
8. **2:30–2:55** — No camera, no hidden notes. Telegram as the people graph. Roadmap.

---

## 6. Stakeholder view

| Stakeholder | What they want | How Recall delivers | Our estimate |
|---|---|---|---|
| **Even Realities** | Calm, camera-free professional utility; something new vs the catalogue; publishable; showcases the SDK | Its privacy philosophy as a working product; first calendar write on the platform; uses `speakerRole` | 9.5/10 |
| **TVM Ventures** | Telegram-native, fundable wedge; consent/authorization | Telegram is identity + consent + delivery; Mini App vault; TON roadmap | 8.5/10 |
| **Daos Hub audience** | Something that fits their networking week | Their exact week, on stage | 9/10 |
| **Google / Telegram** (platforms) | ToS compliance | Official APIs only; minimal scopes; no user-account Telegram access | Low risk |
| **Partner VCs** | Market, model, defensibility | Two-sided consent network; subscription + teams + events | 8.5/10 |

---

## 7. Competitive moat (post-hackathon)

1. **Two-sided network.** Every receipt and Same Card puts the other person in Recall's Telegram flow; consent grows the graph.
2. **Trust as the product.** Receipts, wearer-only capture and never-delete are rules competitors' business models (data, recording) can't easily adopt.
3. **Telegram distribution.** "Scan my Recall" is the growth loop.
4. **First calendar writes on Even Hub.** Publish before others copy.
5. **Portable glasses layer.** Backend + Telegram work without glasses; the lens layer can port to MentraOS (also on G2) or Meta Display web apps.

---

## 8. Business model
- **Free:** one calendar, vault, receipts.
- **Pro ($6–8/mo):** multiple calendars, Outlook, unlimited Same Cards, reminders, priority models.
- **Teams:** shared vaults for sales/BD/recruiting; admin controls; consent records.
- **Events:** organisers pay for attendee connect + Same Card at conferences (venue-paid model, like Smartify/Bloomberg Connects in museums).
- **Enterprise:** Even's Enterprise SDK (alpha since 10 Nov 2026) for managed G2 fleets.

---

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Receipts make people write fewer candid notes | Medium | Private "about the meeting" notes stay owner-only; profile notes go through receipts |
| Receipts used to harass | Medium | Rate limits; block/report in the bot; delete is always available to the subject |
| `speakerRole` accuracy unknown | Medium | Fail closed; hold-to-talk; honest claim |
| Two-sided features need both users | Medium | Works one-sided (receipts only need a bot start); demo with two accounts |
| Google OAuth verification before public launch | Medium | Testing mode now; verification in December |
| Even Hub ToS restricts messaging plug-ins | Low | List as productivity; messaging lives in Telegram, not on the lens |
| Simulator-only demo | Medium | Scripted, labelled recording; limitations section |

---

## 10. Future roadmap

| Version | Timeline | Additions |
|---|---|---|
| v1 — Hackathon | Nov 2026 | Running late + undo, attendee cards, wearer-only notes, QR connect, receipts, Same Card, vault |
| v1.1 | Dec 2026 | Even Hub publish (productivity); ERDN; folder merge; pit-crew cues |
| v1.2 | Q1 2027 | Location "leave now" + arrival brief; Outlook; Hindi/Hinglish dictation (Sarvam) |
| v2 | Q2 2027 | Teams + events; "Met ✓" mutual records on TON; camera-free confirm-on-lens payments (Telegram/TON) |
| v3 | H2 2027 | Ports: MentraOS, Meta Display web apps; open API |
