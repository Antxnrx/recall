# Milestones — Recall

Living tracker. Updated after every meaningful commit.
Status key: ✅ Done · 🔄 In Progress · ⏳ Pending · ❌ Blocked
Owner key: **A** = Anton · **M** = Megh. **27 Nov:** Megh now builds the whole product; Anton restyles the Mini App UI only (contract: `DEVELOPING.md` → Mini App API).

---

## Work split overview

Two parallel workstreams. Each person owns one surface end-to-end.

| Workstream | Owner | Covers |
|---|---|---|
| **Telegram workstream** | **Anton** | Bot (grammY): `/start`, `/pair`, QR connect, receipts, Same Card messages, follow-up delivery, nudges · Mini App: vault, person sheet, receipt view, Same Card view, My QR · people/folder/receipt routes · `initData` auth |
| **G2 workstream** | **Megh** | G2 Even Hub app (all lens pages) · pairing + Google OAuth · Calendar running late + undo · voice pipeline (wearer-only filter, Groq, Claude intent/extraction) · Same Card engine · tests, evals, `.ehpk` |
| **Shared** | **Both** | M0, integration (M4), polish (M5), submission (M6) |

**Sync points:** end of 26 Nov (first real write + first QR card) · end of 27 Nov (golden path).

**Golden path:**
> G2: Push 15 → Calendar moves → Undo · swipe to Sarah's card · hold, dictate → save
> Telegram: Sarah gets the receipt → edits → both Lock the Same Card → follow-ups delivered

---

## M0 — Foundation

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Repo + docs v1 (PRD, TRD, BRD, Milestones) | A | ✅ | `ad31a0c` |
| Backend + Telegram app scaffolded, Supabase schema v1 deployed | A | ✅ | `c2bb5c6` |
| Docs v2 (Recall × meeting moments, consent layer) | M | ✅ | this commit |
| Migrations `000_base` → `002_recall_v2` → `003_recall_v3` written; applied at deploy | M | 🔄 | `megh's` |
| `TELEGRAM_BOT_TOKEN`, webhook secret → `backend/.env` (at deploy) | M | ⏳ | — |
| `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY` → `backend/.env` | M | ⏳ | — |
| Google Cloud project (Testing mode), Calendar + Gmail APIs, OAuth client, test users | M | ⏳ | — |
| Backend deployed to a public HTTPS origin; `/api/health` → 200 | M | ⏳ | — |
| Even Hub simulator + CLI installed; G2 app scaffold (`asr` template) renders | M | ⏳ | — |
| Seed: demo Google account with a Daos Week calendar; 2 Telegram test accounts | Both | ⏳ | — |

**Go/No-Go:** health 200 on the deployed origin; Mini App opens in Telegram; simulator shows a page.

---

## M1 — First real write + first card (26 Nov)

### Megh
| Task | Owner | Status | Last commit |
|---|---|---|---|
| `POST /api/pair/start`, `GET /api/pair/status` | M | ✅ | `megh's` |
| Google OAuth start/callback (browser), encrypted tokens | M | ✅ | `megh's` |
| `GET /api/next` (event + attendees, pre-formatted lines) | M | ✅ | `megh's` |
| `POST /api/late` → actions → `/confirm` → `/undo` (reverse patch) | M | ✅ | `megh's` |
| Organiser check (`organizer.self`) + late note path | M | ✅ | `megh's` |
| G2 pages on fixtures: pairing, idle, next, late list, confirm, undo countdown | M | ✅ | `megh's` |
| Root double tap → `shutDownPageContainer(1)` | M | ✅ | `megh's` |

### Anton
| Task | Owner | Status | Last commit |
|---|---|---|---|
| Bot `/start` + Mini App launch button (menu button set on boot) | M | ✅ | `megh's` |
| Bot `/pair CODE` → link device → **Connect Google Calendar** button | M | ✅ | `megh's` |
| Connect code + `/start <code>` QR connect → create both cards → today's folder | M | ✅ | `megh's` |
| Mini App: Home (folders + search), Folder (player cards), Person sheet, My QR — wired to the API | M | ✅ | `megh's` |
| `initData` HMAC middleware | M | ✅ | `megh's` |

**Go/No-Go:** **Tap "Push 15" in the simulator moves a real Google Calendar event; Undo restores it. Scanning the QR creates a card in the Mini App.**

---

## M2 — Voice, receipts, Same Card (27 Nov)

### Megh
| Task | Owner | Status | Last commit |
|---|---|---|---|
| Mic capture on long press; 15 s cap | M | ✅ | `megh's` |
| Wearer-only filter (`speakerRole` ≠ self → drop; dev toggle for simulator) | M | ✅ | `megh's` |
| `POST /api/voice`: PCM → WAV → Groq → Claude (command vs note) | M | ✅ | `megh's` |
| Intent + `chrono-node`; clarify card | M | ✅ | `megh's` |
| Note extraction (person, company, role badge, topics, commitments) | M | ✅ | `megh's` |
| Attendee player cards on lens (from vault) | M | ✅ | `megh's` |
| `/api/notes/confirm` → triggers receipt | M | ✅ | `megh's` |
| Same Card engine + `/lock`; lens view | M | ✅ | `megh's` |

### Anton
| Task | Owner | Status | Last commit |
|---|---|---|---|
| Receipt message with Approve · Edit · Delete (two-step delete) | M | ✅ | `megh's` |
| Receipt Mini App view (edit form); hard delete | M | ✅ | `megh's` |
| Consent status on notes in Person sheet (and ● ○ (edited) on the lens) | M | ✅ | `megh's` |
| Same Card Mini App view + Lock (and Lock button in chat) | M | ✅ | `megh's` |
| Follow-up delivery with Share button after both lock | M | ✅ | `megh's` |

**Go/No-Go:** golden path works end to end without manual steps.

---

### Added in `megh's` (beyond the original M1–M4 list)
| Task | Owner | Status | Last commit |
|---|---|---|---|
| Glass Status page `/s/:token` (live mic state over SSE) + "Please don't" (server-side block for that capture + 2 min) | M | ✅ | `megh's` |
| Lens: "Sarah asked: no notes · discarded" (polls while listening) | M | ✅ | `megh's` |
| Consent ledger: per-user SHA-256 hash chain, append-only trigger in SQL, `GET /api/ledger` with verification | M | ✅ | `megh's` |
| Same Card counterpart web page `/l/:token` (one-person judge path, signed link) | M | ✅ | `megh's` |
| Conflict-aware late options + etag-protected writes + read-back | M | ✅ | `megh's` |
| Supabase store + migration `backend/supabase/migrations/002_recall_v2.sql` | M | ✅ written, ⏳ apply | `megh's` |
| Developer + deploy guide, Mini App API contract (`DEVELOPING.md`) | M | ✅ | `megh's` |

### Mini App static UI (from `anton/telegram`, merged)
| Task | Owner | Status | Last commit |
|---|---|---|---|
| PlayerCard, FolderCard, Avatar, BottomSheet, CardDetail components | A | ✅ | `8d31f07` |
| Home folder grid, Folder view with role chips, inline rename, merge selection + flow | A | ✅ | `8d31f07` |
| Haptics, Telegram theme, mock-data fallback | A | ✅ | `00ab58d` |

### Added 27 Nov (`megh's`)
| Task | Owner | Status | Last commit |
|---|---|---|---|
| "Who remembers me" + "Forget me" (hard-deletes everything one person keeps about you) | M | ✅ | `megh's` |
| Glass Status page: "Connect on Telegram" (QR = status + connect) | M | ✅ | `megh's` |
| Lens glyph audit: ✓ ✎ ✗ don't render on G2 → ● ○ (edited); test guards every lens string | M | ✅ | `megh's` |
| One Docker image (API + bot + Mini App), CI builds and boots it | M | ✅ | `megh's` |
| Store contract test (memory always; Supabase when given a project) | M | ✅ | `megh's` |
| Same Card on the lens (tap attendee → card → tap to lock) | M | ✅ | `megh's` |
| Late note by Telegram to a connected organiser / guests | M | ✅ | `megh's` |
| Telegram photo + bio on connect (signed photo links) | M | ✅ | `megh's` |
| Locked Same Card → promises + due reminders on both sides | M | ✅ | `megh's` |
| Mini App UI restyle against the API contract | A | ⏳ | — |

## M3 — Vault + nudges (28 Nov)

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Folder rename; role filter chips; role picker on the card | M | ✅ | `megh's` |
| Search across names, companies, topics, notes | M | ✅ | `megh's` |
| T-10 nudge from the bot + due-soon promise reminders with Done | M | ✅ | `megh's` |
| Telegram haptics + back button | M | ✅ | `megh's` |
| Loading / empty / error states | M | ✅ | `megh's` |
| Seed data (6 people, 2 folders, 1 locked Same Card, a connected second user) | M | ✅ | `megh's` |

---

## M4 — Proof (28 Nov)

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Unit tests: time parser, organiser branch, undo, no destructive calls | M | ✅ | `megh's` |
| Unit tests: wearer-only filter, receipt hard delete, Same Card lock rules | M | ✅ | `megh's` |
| SDK page-limit validation + app.json lint | M | ✅ | `megh's` |
| Intent eval (50) · extraction eval (10) · latency | M | ✅ | `megh's` (rules engine; Claude run pending a key) |
| No-keys demo mode (seeded calendar + people) | M | ✅ | `megh's` |
| `.ehpk` packaged (`evenhub pack app.json dist -o recall.ehpk --sdk-ver 0.0.16`) | M | ✅ | `megh's` |
| Scripted simulator recording via automation port + `even-sim-recorder` | M | ✅ | `megh's` |

---

## M5 — Polish + stretch (28 Nov, only if M1–M4 are green)

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Pit crew: `/cue` → lens card → ✓ (for the live Demo Day pitch) | A + M | ⏳ | — |
| Folder merge | M | ✅ | `megh's` |
| Nod/shake as alternative confirm (labelled replayed IMU) | M | ⏳ | — |
| "Met ✓" on TON testnet (opt-in, hash only) | A | ⏳ | — |

---

## M6 — Submission (29 Nov)

| Task | Owner | Status | Last commit |
|---|---|---|---|
| Code freeze 15:00 IST | Both | ⏳ | — |
| Demo video ≤ 3 min (opens on Push 15) | A | ⏳ | — |
| README: criteria → evidence table, glasses screenshots, video transcript, setup, eval numbers, privacy, limitations, pre-23-Nov disclosure, Cue prior-art line, 5 feature requests | M | ⏳ | — |
| Secrets check; `.env.example` only | M | ⏳ | — |
| DoraHacks submission: Track 04 primary + Track 01 + Best Telegram | A | ⏳ | — |
| **Submitted by 22:00 IST** (deadline 30 Nov 01:29 IST) | Both | ⏳ | — |

---

## Cut order

1. **Cut first:** all M5 stretch
2. **Cut second:** T-10 nudge, search
3. **Cut third:** free-speech commands ("move it to tomorrow at ten") — keep Push 10/15 and "10 late"
4. **Cut fourth:** Same Card on the second lens — keep it in the Mini App
5. **Never cut:** real Calendar write with confirm + undo · dictated note → card · receipts with real delete · QR connect · tests + eval numbers · README evidence table

**Rule:** if any "never cut" item isn't real by end of 27 Nov, drop everything in M3/M5 and finish it.

---

## Feature requests to file with the submission

1. Let plug-ins use Even AI speech-to-text
2. IMU, location and `speakerRole` injection in the simulator automation API
3. System-browser hand-off for OAuth from the WebView
4. A background session for user-started tasks
5. A system confirm sheet for third-party writes
