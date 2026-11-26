# Research — Recall

Everything gathered on 25–26 Nov 2026 that informs Recall (v2: meeting moments + consent-first people memory).
Labels: **(V)** verified first-hand from a primary source, the Even Hub storefront API, SDK typings or competitor code · **(R)** reported by press or a secondary source · **(I)** our inference. All scores are (I).

---

## 1. The hackathon

| | |
|---|---|
| Name | Heads Up: Even Realities Hackathon by TVM Ventures & Daos Hub |
| Page | https://dorahacks.io/hackathon/even-realities (DoraHacks id 2477) |
| Build week | 23–29 Nov 2026, online |
| **Deadline** | **29 Nov 23:59 Dubai = 19:59 UTC = 30 Nov 01:29 IST** |
| Judging | 30 Nov – 1 Dec; finalists announced 1 Dec |
| Demo Day | 3 Dec, 14:00–18:00 Dubai, Daos Hub; remote allowed |
| Hardware | Not required; simulator video accepted |
| Field | ~71 submissions, 507 hackers (evening 25 Nov) |

**Prizes (V):** $10,000 USDT on TON + up to 10 G2. Grand Prize $2,000 + 2 G2; each track 1st $1,250 + G2, 2nd $375; Best Telegram integration $1,000; Community Partner Award up to $500. One cash prize per project. Paid within 7 days of Demo Day, no KYC.

**Judging (V):** Usefulness on G2 30% · **Read and write 25% (judged first)** · Technical execution 20% · UX for display and voice 15% · Business potential and safety 10%. The brief: "one thing on screen and a few words… not dashboards"; build "something new, or something clearly better" than the Hub catalogue; demo video and README "matter a lot".

**Track 04 brief (V):** "A short brief before your next meeting, your inbox cleared in 30 seconds, answers from your own notes; reply to an email, add a task or **move a meeting by voice**." Apps: Claude, ChatGPT, OpenRouter, Notion, Google Workspace.

**Rules:** teams 1–4, one team per person; build during the window and disclose pre-existing work; testnet/paper/read-only for money; no keys in the repo; respect services' terms and people's privacy.

**Submit:** public repo + README, video ≤ 3 min, description; optional feature requests (≤5) and `.ehpk`.

---

## 2. Even Realities

- Founded Shenzhen, June 2023, by Will Wang (ex-Apple Watch); CTO Tom Ouyang; 300–400 staff; own lens factory (R).
- G1 (2024); **G2 + R1 ring launched 12 Nov 2025 at $599 / $249** (V).
- **$150M at ~$1B** (6 Jul 2026), led by Meituan with Tencent; profitable per the CEO (R).
- Over half of users in the US, Japan #2; not yet sold in mainland China (R).
- **Buyers: mostly professionals aged 30–50, a third executives** (R).
- Unit sales disputed: ">10,000" (TechCrunch) vs "hundreds of thousands" (COO) (R).

**Bullish on (V):** display as the interface; quiet, proactive AI; professional productivity; agents (Terminal Mode, Even AI 2.0 launching Hub apps by voice); open platform ("Depth from us. Breadth from everyone who shows up"); privacy ("the default has to be collect nothing").
**Bearish on (V):** camera glasses (12 Oct 2026 open letter calling for a temporary ban); Meta's data model; "a phone on your face"; the "AI glasses" label.

**What this means for Recall (I):** calm, camera-free professional utility; complement Even's Conversate/Knowledge Base (meeting transcription) rather than copy it; **act** where Even's Dashboard only displays; never capture bystanders.

---

## 3. G2 and R1

| | G2 | R1 |
|---|---|---|
| Price | $599 ($649 Brown 2) | $249 ($179 with G2, holiday promo) |
| Display | Binocular green micro-LED, 640×350 panel, **576×288 app canvas**, 4-bit greyscale, 1,200 nits | — |
| I/O | 4 mics, **no camera, no speaker**, temple touchpads, IMU, BLE 5.4 | Tap, double tap, swipe, long press (shared with temples) |
| Battery | ~2 days + 7 charges from case | 3–4 days |

**First-party features (v2.4.0, 26 Oct 2026):** Even AI 2.0, Conversate (Prep Notes, Pro), Knowledge Base, AI Cue Expert, Translate, Teleprompt, Navigate, **Dashboard (calendar, read-only)**, Reminders, QuickNote, Terminal Mode.

**Reviews:** Engadget 6.9/10 ("erratic, difficult to use controls"); Gizmodo 3/5; TechCrunch found no compelling third-party app. Loved: design, display, privacy, Translate, Teleprompt. Hated: bugs, controls, **notifications you can't act on**, fixed widgets, weak navigation.

---

## 4. Even Hub platform

**Store (V):** public since 3 Apr 2026 (~50 apps then); **891 apps from 555 creators on 25 Nov 2026** (enumerated via the storefront API). Free-only. Manual review.

**Calendar apps on the store (V):** Calendar, Calendar G2, Agenda G2, InFocusGlance, Glance Calendar, Morning G2 and more. **No tagline mentions rescheduling, "running late" or writing to a calendar.**

**SDK 0.0.16 (V):**
- Web app in the Even phone app's WebView; glasses render containers and send input.
- 576×288; max 4 image + 8 other containers per page; one input container; one fixed non-monospaced font; brightness 0–4; list items ≤ 63 bytes.
- Input: click, double click, swipe up/down, long press (+ release); contextual menu.
- Mic: PCM 16 kHz s16le mono; per-frame `speakerRole` (self/other/unknown) and raw `direction` tag on hardware.
- Location (one-shot + streaming), IMU, phone camera/album, storage, device info (`isWearing`, battery), user info.
- **Not available:** speech-to-text, TTS, audio out, push, background, notifications access, wake word, haptics, system browser.
- Network: whitelist by full origin **and** CORS; keys must stay server-side.
- **Google sign-in blocked in the WebView** (`disallowed_useragent`); device flow excludes Calendar/Gmail scopes → pairing code + real-browser OAuth.

**Simulator 0.9.5 (V):** mic works; **no location, IMU null, no status events**, no injection endpoints; automation API (`/api/input`, `/api/screenshot/glasses`, `/api/console`).

**Store QA (V):** root double tap → `shutDownPageContainer(1)`; works with phone locked; alive after 2 min idle; every permission used; no "Even" in the name; no URLs outside the whitelist; no financial advice/medical/emergency routing.

**Developer ToS (V):** Hub "does not support" financial, health, education, instant-messaging or children's plug-ins. Recall lists as productivity; messaging lives in Telegram, not on the lens.

**Shortcut (V):** a developer-only Even AI "Agent Configuration" routes Even AI voice commands to your own OpenAI-compatible endpoint, a possible "Hey Even, push my next meeting" path on hardware.

---

## 5. Competition inside the hackathon

63 submissions reviewed (59 public repos read, code not run); ~71 by the evening of 25 Nov.

| Cluster | Count |
|---|---|
| Telegram inbox/digest + AI reply | 18 |
| Hyperliquid perp HUDs | 9 |
| Polymarket odds / paper bets | 8 |
| Binance / CEX tickers and sessions | 8 |
| Wallets, payments, on-chain alerts | 5 |
| Telegram operator tools | 4 |
| **AI & Work** | **4 visible + 1 hidden** |
| Translation, captions, dementia care | 1 each |

**Track 04 rivals:**
| Entry | What it does | Calendar access |
|---|---|---|
| **Glance Brief** | Next meeting + unread inbox; reply saved as a Gmail draft | **Read-only** (`calendar.readonly`) |
| **Nod** | Claude triages Gmail; 3-line brief + 3 replies; precision/recall 1.00 vs 0.50 | **Read-only** |
| **Kept** | Spoken promises → Notion rows | None |
| **Aside** | Notion tasks; done with a tap | None |
| FUSE Brief (hidden) | Brief | Unknown |

**Nobody writes to Calendar; nobody uses Google Drive (V, code grep).**

**Quality bar (V):** real write actions; a criteria → evidence table; no-keys demo mode; pairing-code login; tests (39/59 have any); simulator-automation videos (27/59); quantitative evals; privacy section; feature requests (24/59); `.ehpk` (14/59); pre-23-Nov disclosure.

---

## 6. Market and other platforms

- IDC: ~13M smart glasses in 2026; Meta 68.7% of Q2 shipments; display glasses 14.3% (IDC) or ~4% (Counterpoint, narrower definition).
- Counterpoint H1 2026: AI glasses +263% YoY; display segment +449%; Rokid 41%, Meta 37%, Even 11%.
- Owners' benefits (S&P, Q3 2026): productivity 44%, memory 20%, vision 18%, hearing 15%.

| Platform | Display | Developer access | Calendar actions? |
|---|---|---|---|
| Meta Ray-Ban (Gen 2/3, Oakley, Audio) | No | Toolkit 1.0; **no public submissions** | Not found |
| Meta Ray-Ban Display ($799) | Yes | Sideloaded web apps (~26) | Not found |
| Google/Samsung Android XR (10 Dec 2026) | No | Alpha SDK; no glasses store | Gemini (not third-party) |
| Snap Specs ($2,195) | Yes | Lens Studio; store | Not found |
| Mentra / MentraOS (runs on G2) | Varies | MIT SDK; store offline since Aug | Not found |
| Brilliant Labs Halo | Yes | Most open; no store | Not found |
| **Even G2** | Yes | **Even Hub store, 891 apps** | **Read-only only** |

**Gap across all platforms (I):** no account/OAuth layer for glasses apps to act on your behalf with confirm + undo. Recall fills it with its own backend.

---

## 7. Track API realities (for Recall)

| API | Notes |
|---|---|
| Google Calendar | `events.list`, `events.patch` with `sendUpdates=all`; check `organizer.self` |
| Gmail | `drafts.create` / send to organiser after confirm |
| OAuth | Real-browser sign-in via a bot button after `/pair`; Testing mode refresh tokens ~7 days; device flow excludes Calendar/Gmail scopes |
| Telegram Bot API | Bot sees only chats with users who started it; `getChat` gives name, username, photo, bio of users who started it; no contacts or DMs; bots can't see other bots' messages; inline buttons for Approve/Edit/Delete/Lock; `switch_inline_query` for Share |
| Telegram Mini App | `initData` must be HMAC-validated server-side |
| Claude | Strict JSON for intent, extraction, Same Card, drafts; keys server-side |
| Google Drive (stretch) | `files.list` (`fullText contains`), `files.export` to text |
| Groq STT | `whisper-large-v3-turbo`, $0.04/audio hour, 216× real-time |

---

## 8. Past smart-glasses hackathon winners

**LA Hacks 2026 (UCLA, 17–18 Oct), Even Realities challenge (V):**
- **CoachLens:** a martial-arts coach logs notes by voice; agents prepare follow-ups; "short lens interaction, longer review on the phone".
- **Focal:** background agents; "three picks, not fifty links"; the answer appears "only when it's ready. Then it's gone"; one tap adds to the Amazon cart.
- **Verity / Floor Sense:** restaurant task queue, one card at a time.
- Memory and caption-only entries (Catch, Rete, HALO) won nothing from Even.

**Others:** Mentra 1.0 hackathon (AugmentedChords, FilippeOS, Proactive Debater), Snap Lensathon (Decisionator), Meta Global AI hackathon (Punchwalk: real job, real output).

**What wins (I):** a named person in a hands-busy moment · one glanceable card · voice or one tap that **acts**, with human approval · AI off the lens · first-person story. Recall matches all five (founder at Daos Week; one card; Push 15 / Lock; Claude + Groq off the lens; first-person demo).

Even's Seattle Builders' Day prize names: Best Everyday Use Case, Best Brand Fit, People's Choice.

---

## 9. Grants and programs

| Program | Amount | Status (26 Nov) | Fit |
|---|---|---|---|
| Heads Up hackathon | $10k + G2 | Open → 29 Nov | High |
| TVM Ventures (Demo Day) | Seed cheques | 3 Dec for finalists | Medium (TON/Telegram focus) |
| Even Hub + ERDN credits/grants | Discretionary, unpublished | Requires a published app | High |
| Even Developer Campaigns | Per campaign | Framework only (20 Nov) | High once live |
| ERDN Pitch Program | Prototype G2 (keep it after a 120-day prototype) | Quarterly; form not found | High (no hardware) |
| Even Enterprise SDK alpha | Licences | Open by application | Medium |
| MentraOS grants | $2k–$20k | Open (MentraOS build) | Medium; tell Even before joining ERDN |
| AWS Activate Founders | $1–5k credits | Rolling | High |
| Microsoft for Startups | Up to $150K credits | Rolling | Medium |
| Claude for Startups | Up to $100K API via partner VC | Closed (cohort full) | High when reopened |
| Meta / Android XR glasses grants | $200K / unpublished | Closed | — |
| India (SISFS, state schemes) | Up to ₹20 lakh / ₹1 crore | Needs incorporation + DPIIT | Later |

**ERDN exclusivity:** no selective programs from MemoMind, Halliday, Nimo, RayNeo or Sharge during membership + 2 months.

---

## 10. Scorecards

### 10.1 Rubric (each 1–5, weighted, ×20)

| Option | Useful 30 | R&W 25 | Tech 20 | UX 15 | Biz 10 | Score |
|---|---|---|---|---|---|---|
| **Recall v2 (this plan), scope kept** | 5 | 5 | 4 | 4 | 5 | **93** |
| Recall v2, if scope creeps | 5 | 5 | 3 | 4 | 5 | 89 |
| Meeting-logistics only (no people layer) | 5 | 5 | 4 | 4 | 4 | 91 |
| Recall v2 without calendar (people only) | 3 | 4 | 4 | 4 | 4 | 74 |
| **Recall v1 (25 Nov docs)** | 3 | 3 | 2 | 3 | 1 | **52** |
| Slack incident commander | 4 | 5 | 4 | 4 | 4 | 85 |
| Bybit/OKX demo session | 3 | 5 | 4 | 4 | 3 | 77 |
| Gram Wallet approvals | 3 | 5 | 4 | 4 | 3 | 77 |
| Venue location agent | 3 | 4 | 4 | 4 | 3 | 72 |

**Execution range:** ≈95 with real integrations, tests, evals and an evidence-first README; ≈59 as a mocked demo.

### 10.2 Why v1 scored 52
| v1 element | Problem |
|---|---|
| IMU head-direction zones | Gyro yaw drifts without correction (accelerometer gives pitch/roll, not heading); people move; simulator IMU is always null |
| Telegram contact sync + DM history | Bot API has no contacts endpoint and can't read DMs; MTProto user clients risk bans |
| Live cards from the other person's audio | Records bystanders — against Even's philosophy; overlaps Conversate |
| Background capture | Even Hub is foreground-only |
| SDK calls in TRD v1 | `EvenHub.on('imu')`, `IMUInputPace.SLOW`, `"imu"` permission don't exist |
| Box-drawn card frames | Font isn't monospaced |

### 10.3 Stakeholder view (our estimates, /10)

| Stakeholder | Meeting-logistics only | **Recall v2** | Recall v1 |
|---|---|---|---|
| Even Realities (judges, platform) | 8 | **9.5** | 3 |
| TVM Ventures | 4 | **8.5** | 5 |
| Daos Hub / Demo Day audience | 6 | **9** | 6 |
| Platform compliance (Google, Telegram) | 9 | **9** | 3 |
| Partner VCs | 6 | **8.5** | 3 |

---

## 11. Novelty and prior art for Recall's features

Checked 25–26 Nov 2026 against personal CRMs, AI wearables, research papers, the 891-app Even Hub catalogue and the 59 public hackathon repos. Several sources were read via search summaries, so claims are phrased as "we couldn't find…", not "first ever".

| Feature | Verdict | Closest prior art | Honest claim |
|---|---|---|---|
| **Ask-to-Remember receipts** (subject sees, approves, edits, deletes what's stored about them) | **Novel** | No CRM (Clay, Dex, Folk, Monica, Covve) notifies contacts; Limitless had a generic "people near a wearer" page, no per-person receipt | "We couldn't find another people-memory app the remembered person can see into" |
| **Same Card** (both sides lock one shared next-steps card) | **Novel** | Snap Spectacles Connected Lenses (shared AR in a room, dev kit only); Kept (hackathon) captures only your own promises | "Two people, one card, both lock" |
| **Only hears you** (drop non-wearer frames before transcription) | **Novel on G2**; partly done elsewhere | Bee (Amazon) focuses on the trained wearer voice; Limitless Consent Mode (discontinued); MeMic (CHI '24); Meta arXiv 2509.14430 | "The first G2 app that drops other people's voices before transcription"; no voiceprints stored |
| **Calendar write with undo from glasses** | **First** among the store and hackathon | All 15+ Hub calendar apps read-only; Glance Brief and Nod use `calendar.readonly` | "Moves the meeting, not just shows it" |
| Pit crew (teammate cue cards to the lens with read receipts) | Unclaimed combination | Call-centre whisper coaching (audio); RayNeo producer-driven teleprompter; Kerbcue (Telegram → card → tap for couriers) | "Whisper coaching for in-person meetings" — stretch |
| "Met ✓" on TON | New on TON as person-to-person | AtOM (Ethereum), Zupass, POAP, TON Society check-in SBTs | Credit prior art — stretch |
| Agent-to-agent rescheduling | **Done** (Blockit AI, $5M Sequoia) | — | Not built |
| Talk-time meter | **Done** (Yoodli, WhoTalks, 2016 Google Glass study) | — | Not built |
| Speaker attribution by mic direction | **Done** (Google SpeechCompass, Snap patent; Even Conversate labels speakers) | — | Not built |

**Closest G2 prior art — Cue (LA Hacks 2026):** "hold a temple, say a name, three cards appear, then the lens goes quiet." It won a different sponsor's prize, not Even's. Recall differs: calendar-triggered (no saying names aloud in front of someone), acts as well as recalls (moves the meeting, sends the follow-up), and people join only by scanning your QR and can see what's stored.

**SDK capabilities used by Recall that are rare in the field (V, repo grep):** `audioEvent.speakerRole` (3 of 59 repos, none for privacy filtering); `isWearing` (mocks only); location (1 repo, a "find me" pin).

**Legal notes (not legal advice):** US federal law is one-party consent; several states require all-party consent for recording. Capturing only the wearer's voice greatly reduces exposure but doesn't remove it (other voices are briefly processed before being dropped). No voiceprints → clear of biometric laws like Illinois BIPA. GDPR's personal-use exemption likely applies, but receipts voluntarily give subjects access, correction and erasure.

**Meta context:** face-recognition people memory ("Connections") drew backlash in June 2026 (reported); camera lawsuits in the US and Germany. Recall's consent-first, camera-free approach is the opposite position.

---

## 12. Sources

- DoraHacks: https://dorahacks.io/hackathon/even-realities
- Demo Day: https://luma.com/inbw26dh
- Even docs: https://hub.evenrealities.com/docs/get-started/architecture · device APIs https://hub.evenrealities.com/docs/build/device-apis · networking https://hub.evenrealities.com/docs/build/networking · simulator https://hub.evenrealities.com/docs/test/simulator · submission https://hub.evenrealities.com/docs/ship/app-submission · FAQ https://hub.evenrealities.com/docs/reference/faq
- Storefront API: https://hub.evenrealities.com/api/v1/storefront/search
- SDK: https://www.npmjs.com/package/@evenrealities/even_hub_sdk · templates https://github.com/even-realities/evenhub-templates
- Developer ToS: https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service
- ERDN terms: https://support.evenrealities.com/hc/en-us/articles/17725432852751-Even-Realities-Developer-Network-Membership-Terms-and-Conditions
- Pitch Program: https://support.evenrealities.com/hc/en-us/articles/17473080108815-ERDN-Pitch-Program-Terms-and-Conditions
- Agent Configuration tutorial: https://support.evenrealities.com/hc/en-us/articles/16280926743695-Tutorial-Bridging-G2-to-OpenClaw-Bring-Your-Own-Agent
- TechCrunch funding: https://techcrunch.com/2026/07/06/smart-glasses-maker-even-realities-hits-1b-valuation-with-150m-funding-led-by-meituan-tencent/
- "No More Camera Glasses": https://www.evenrealities.com/en-IE/blogs/stories/no-more-camera-glasses-by-will-wang-founder-ceo-even-realities
- Engadget review: https://www.engadget.com/2288658/even-realities-g2-smart-glasses-review/
- IDC: https://www.idc.com/resource-center/blog/meta-connect-2026-more-glasses-on-more-faces/
- Counterpoint: https://counterpointresearch.com/en/insights/global-ai-glasses-shipments-surge-263-percent-yoy-with-display-less-ai-glasses
- S&P Global survey: https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/09/smart-glasses-and-ai-in-the-us-benefits-and-opportunities
- Meta Wearables FAQ: https://developers.meta.com/wearables/faq/
- Google OAuth limits: https://developers.google.com/identity/protocols/oauth2/limited-input-device · https://developers.googleblog.com/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/
- Groq STT: https://console.groq.com/docs/speech-to-text
- LA Hacks 2026: https://la-ai-hackathon-2026.devpost.com/ · CoachLens https://devpost.com/software/coachlens · Focal https://devpost.com/software/focal-pi2qfe · Verity https://devpost.com/software/verity-your-personal-restaurant-helper
- Competitors: Glance Brief https://github.com/Khazmi-lab/glance-brief · Nod https://github.com/Class-now/nod-g2
- Prior art: Limitless consent mode https://help.limitless.ai/en/articles/9130491 · MeMic (CHI '24) https://doi.org/10.1145/3613905.3650872 · Yoodli https://yoodli.ai/blog/yoodli-weekly-tip-say-more-with-less · EPFL Glass study https://infoscience.epfl.ch/record/223761 · Cue https://devpost.com/software/cue-ja0e4m · Kerbcue https://github.com/Mzee04/kerbcue
- Telegram Bot API: https://core.telegram.org/bots/api · bots FAQ https://core.telegram.org/bots/faq
