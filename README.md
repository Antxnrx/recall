# Recall

Spatial social memory for Even Realities G2 + Telegram.

> Face someone. Their context surfaces. Walk away and never forget them again.

Built for the **Heads Up: Even Realities Hackathon** by TVM Ventures & Daos Hub  
Nov 23–29, 2026 · $10,000 prize pool

---

## What it is

Recall is a two-surface product:

**On your G2 glasses** — an ambient social memory layer. The IMU tracks which of 6 directional zones you're facing. Face someone → their player card surfaces on the 576×288 monochrome lens display (name, role badge, last memory snippet). Hold the temple button → voice-record a live intro. Groq Whisper transcribes it, LLaMA 3.1 extracts the person + classifies their role, and they're saved to your vault.

**On Telegram** — a visual memory vault. Everyone you've met lives as a player card organised into event folders. Merge day folders into named events (`ETHIndia 2026 — Day 1`). Search across all contacts. Assign anyone back to a G2 zone from the app. The spatial radar view shows who lives in which direction around you.

---

## Tracks

| Track | Integration |
|---|---|
| **01 · Messaging & News (Primary)** | Telegram Bot + Mini App as the memory vault |
| **04 · AI Assistants & Work (Secondary)** | Groq (Whisper + LLaMA) for voice capture + role classification |
| **Special: Best Telegram Integration** | $1,000 — dual eligible |

---

## Setup

```bash
# 1. Clone
git clone <repo> && cd recall

# 2. Backend
cd backend
cp .env.example .env   # fill in SUPABASE_URL, SUPABASE_SERVICE_KEY, GROQ_API_KEY, TELEGRAM_BOT_TOKEN
npm install
npm run seed           # seeds 4 demo people, 2 folders, 3 zones
npm run dev            # API on localhost:3001

# 3. Telegram Mini App
cd ../telegram-app
cp .env.example .env   # set VITE_API_URL=http://localhost:3001
npm install
npm run dev            # UI on localhost:5174

# 4. G2 simulator
# Serve g2-app/ with any static server:
cd ../g2-app && python3 -m http.server 8080
# Open http://localhost:8080 — arrow keys = zone, Space = record
```

---

## Architecture

```
G2 Even Hub WebView              Telegram Mini App (React + Vite)
  ├─ IMU → 6-zone detection         ├─ Home: event folder grid
  ├─ Person card overlay            ├─ People: spatial radar + all contacts
  ├─ Voice → base64 PCM             ├─ Folder: role-filtered player cards
  └─ /api/voice/chunk               └─ CardDetail: memories + zone picker
         │                                       │
         ▼                                       ▼
  Hono API (Node.js, port 3001)  ◄──────────────┘
  ├─ /api/people   CRUD + latest_memory join
  ├─ /api/folders  CRUD + merge
  ├─ /api/zones    zone←→person mapping
  ├─ /api/voice    Groq Whisper + LLaMA entity extraction
  └─ /api/telegram grammy bot + contact sync
         │
         ▼
  Supabase (Postgres)
  recall_users · people · memories · folders · folder_people · zone_assignments
```

**AI pipeline:** PCM audio → Groq Whisper (transcription) → LLaMA 3.1-8b-instant (entity extraction + role classification: Builder / Trader / Creator / Investor / Protocol / Other)

---

## Key differentiators

- Only submission using G2's IMU for **spatial** social context (head direction = zone = person)
- Only submission combining wearable display + Telegram social graph
- Player card format — visual memory, not text notes
- Spatial radar visualization in Mini App mirrors the G2 compass
- No camera. No facial recognition. Ethically positioned.

---

## DoraHacks submission copy

**Tagline:** Spatial social memory for smart glasses — remember everyone you meet.

**Description:**

At events like ETHGlobal, you meet 50+ people in 48 hours. Names fade. Contexts vanish. Telegram DMs get lost. You leave with no structured memory of who you talked to or what mattered.

Recall turns your Even Realities G2 glasses into a spatial contact layer. Turn your head toward someone in the room → their name, role, and last conversation snippet appear in your lens display. Hold the temple button → voice-record an intro. The transcript is extracted by Whisper + LLaMA, the person is classified (Builder / Trader / Investor / Protocol), and they're saved to your Telegram Mini App memory vault — organised by event folder, searchable, with zone-based direction assignments.

**How it works:**
- **G2 app** (Even Hub WebView): IMU gyroscope integration detects which of 6 directional zones (60° each) you're facing. Matching person card overlays in the 576×288 green-on-black monochrome display.
- **Voice pipeline**: PCM audio → base64 → Groq Whisper (transcription) → LLaMA 3.1 (entity extraction + role classification) → Supabase
- **Telegram Mini App**: Contact vault with event folders, role-filter chips, spatial radar view, person cards with memory snippets, zone assignment UI

**Tech stack:** Even Realities G2 · Even Hub SDK · Hono (Node.js) · Supabase · Groq (Whisper + LLaMA 3.1) · grammy Telegram bot · React + Vite · TypeScript

**Why it wins:** Recall is the only project that makes the G2's IMU + mic work together as a social intelligence layer — not a productivity tool. The hardware interaction model (head direction = zone = person) is novel, immediately demoable in a room full of judges, and impossible to replicate without the G2.

---

## Docs

| Document | Contents |
|---|---|
| [PRD](docs/PRD.md) | Product vision, features, user stories, success metrics |
| [TRD](docs/TRD.md) | Architecture, data models, API contracts, build timeline |
| [BRD](docs/BRD.md) | Business case, competitive landscape, differentiation, prize strategy |
