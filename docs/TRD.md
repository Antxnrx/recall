# Technical Requirements Document — Recall

**Version:** 1.0  
**Date:** November 25, 2026  
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)  
**Author:** Anton Raj Singh

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    CLIENT SURFACES                       │
├──────────────────────┬──────────────────────────────────┤
│    G2 Even Hub App   │      Telegram Mini App            │
│    (HTML/CSS/JS)     │      (React + Tailwind)           │
│                      │                                   │
│  - IMU yaw tracking  │  - Player card grid               │
│  - Card display      │  - Memory folder view             │
│  - Voice capture     │  - Folder merge UI                │
│  - PCM audio stream  │  - Contact sync                   │
└──────────┬───────────┴────────────────┬─────────────────┘
           │                            │
           │         REST API           │
           └────────────┬───────────────┘
                        │
           ┌────────────▼───────────────┐
           │         BACKEND            │
           │   (Hono / Cloudflare       │
           │    Workers or Vercel)      │
           │                            │
           │  - Knowledge Graph API     │
           │  - Voice pipeline          │
           │  - Telegram Bot            │
           │  - Claude integration      │
           │  - Whisper STT             │
           └────────────┬───────────────┘
                        │
           ┌────────────▼───────────────┐
           │        DATABASE            │
           │   Supabase (Postgres)      │
           │                            │
           │  - people                  │
           │  - memories                │
           │  - folders                 │
           │  - folder_people           │
           └────────────────────────────┘
```

---

## 2. Tech Stack

| Layer | Technology | Reason |
|---|---|---|
| G2 app | Vanilla HTML/CSS/JS | Even Hub requirement — no bundler in WebView |
| Telegram Mini App | React + Vite + Tailwind | Fast scaffold, design system ease |
| Backend | Hono on Cloudflare Workers | Edge-native, low latency, free tier generous |
| Database | Supabase (Postgres) | In Anton's existing stack, free tier, real-time capable |
| STT | Groq Whisper API | 10–30× faster than OpenAI Whisper, free during beta |
| LLM | Claude claude-sonnet-4-6 | Entity extraction + role classification |
| Telegram | Grammy (bot framework) | TypeScript-native, clean API |
| Deploy | Cloudflare Workers (API) + Vercel (Telegram app) | Both have zero-config deploys |

---

## 3. G2 Even Hub App

### 3.1 App structure

```
g2-app/
├── index.html          # entry point
├── app.json            # Even Hub config (whitelisted domains)
├── src/
│   ├── main.js         # app bootstrap
│   ├── imu.js          # IMU tracking + zone detection
│   ├── card.js         # card render + display logic
│   ├── voice.js        # audio capture + stream to backend
│   └── api.js          # backend REST client
└── styles/
    └── card.css        # monochrome card styles
```

### 3.2 Even Hub SDK usage

```js
// IMU — slow pace is sufficient for yaw tracking
EvenHub.imuControl(true, IMUInputPace.SLOW);
EvenHub.on('imu', (data) => handleImuData(data));

// Mic — glasses mic preferred, falls back to phone
EvenHub.audioControl(true, AudioInputSource.GLASSES_MIC);
EvenHub.on('audioData', (pcmChunk) => streamAudio(pcmChunk));

// Display — render HTML to G2 lens
EvenHub.setContent(renderCard(person));
```

### 3.3 IMU yaw tracking

```js
// Calibration
let baseline = 0;
function calibrate() {
  baseline = currentYaw;  // set on double-tap during setup
}

// Accumulate yaw from gyroscope deltas
let currentYaw = 0;
function handleImuData({ gyroscope }) {
  currentYaw += gyroscope.z * DELTA_T;  // integrate yaw
  currentYaw = normalizeAngle(currentYaw);
  updateActiveZone(currentYaw - baseline);
}

// Zone detection
const ZONE_WIDTH = 60;   // degrees (6 zones)
const DEAD_ZONE = 10;    // degrees to prevent flicker

function updateActiveZone(relativeYaw) {
  const zone = Math.floor((relativeYaw + 180) / ZONE_WIDTH) % 6;
  if (zone !== activeZone && Math.abs(relativeYaw - zoneCenter(zone)) > DEAD_ZONE) {
    activeZone = zone;
    onZoneChange(zone);
  }
}
```

**Gyroscope drift mitigation:**
- Drift accumulates over time — gyroscopes are noisy
- Mitigation: accelerometer-based correction (gravity vector gives absolute pitch/roll, constrains yaw drift)
- For hackathon: recalibration gesture (long press) resets baseline; acceptable UX

### 3.4 Card display

The G2 display is 576×288, monochrome green. The WebView renders HTML which is composited to the lens.

```js
function renderCard(person) {
  if (!person) return renderIdle();
  return `
    <div class="card">
      <div class="card-header">
        <span class="name">${person.name}</span>
        <span class="handle">@${person.telegram_username || '—'}</span>
      </div>
      <div class="divider"></div>
      <div class="card-meta">
        <span class="role">${person.role_badge}</span>
        <span class="level">· Lv ${person.level}</span>
      </div>
      <div class="topics">${person.topics.slice(0,3).join(' · ')}</div>
      <div class="divider"></div>
      <div class="memory">"${person.latest_memory}"</div>
    </div>
  `;
}
```

**Display constraints:**
- Max 42 characters per line (established by existing G2 apps)
- Font: monospace, minimum 14px equivalent
- No images (bandwidth + monochrome rendering not worth it in v1)
- Transitions: CSS opacity fade, 150ms

### 3.5 Voice capture and streaming

```js
// PCM audio arrives as Int16Array chunks at 16kHz
let audioBuffer = [];

function streamAudio(chunk) {
  audioBuffer.push(...chunk);
  // Flush every 2 seconds to backend
  if (audioBuffer.length >= 32000) {  // 2s at 16kHz
    flushAudio();
  }
}

async function flushAudio() {
  const chunk = audioBuffer.splice(0, 32000);
  const response = await api.post('/voice/chunk', {
    audio: Array.from(chunk),
    session_id: currentSession,
    zone: activeZone
  });
  if (response.entity) updateCardLive(response.entity);
}
```

### 3.6 app.json (Even Hub config)

```json
{
  "name": "Recall",
  "version": "1.0.0",
  "permissions": ["imu", "microphone"],
  "allowedDomains": [
    "recall-api.workers.dev",
    "api.groq.com"
  ]
}
```

---

## 4. Telegram Mini App

### 4.1 App structure

```
telegram-app/
├── index.html
├── package.json
├── vite.config.ts
└── src/
    ├── main.tsx             # entry, Telegram.WebApp init
    ├── App.tsx              # router
    ├── pages/
    │   ├── Home.tsx         # folder grid
    │   ├── Folder.tsx       # card grid within a folder
    │   └── Card.tsx         # full card detail (bottom sheet)
    ├── components/
    │   ├── FolderCard.tsx
    │   ├── PlayerCard.tsx
    │   ├── MergeFlow.tsx
    │   └── CardDetail.tsx
    ├── hooks/
    │   ├── useFolders.ts
    │   └── usePeople.ts
    └── lib/
        ├── api.ts           # backend client
        └── telegram.ts      # Telegram.WebApp wrapper
```

### 4.2 Telegram Mini App SDK integration

```ts
import WebApp from '@twa-dev/sdk';

// Init on mount
WebApp.ready();
WebApp.expand();  // full-screen

// Theme — always dark, matches Telegram
document.documentElement.style.setProperty(
  '--tg-theme-bg-color', WebApp.themeParams.bg_color
);

// Main button for confirm actions (merge, rename)
WebApp.MainButton.setText('Merge & Rename');
WebApp.MainButton.onClick(() => handleMergeConfirm());
WebApp.MainButton.show();

// Haptic feedback
WebApp.HapticFeedback.impactOccurred('medium');  // on card tap
WebApp.HapticFeedback.notificationOccurred('success');  // on merge complete
```

### 4.3 Merge flow state machine

```
IDLE
 │
 ├─ long press folder ──► SELECTING
 │                           │
 │                    select more folders
 │                           │
 │                    tap "Merge" ──► NAMING
 │                                      │
 │                              enter name + confirm
 │                                      │
 │                                   MERGING (async)
 │                                      │
 │                               ──► IDLE (merged folder shown)
```

### 4.4 Player card visual spec

Role badge color system (CSS accent, monochrome base):

| Role | Accent color | Icon |
|---|---|---|
| Builder | `#3B82F6` (blue) | ⬡ |
| Trader | `#10B981` (green) | ◈ |
| Creator | `#F59E0B` (amber) | ◇ |
| Investor | `#8B5CF6` (purple) | ◆ |
| Protocol | `#EC4899` (pink) | ⬢ |
| Other | `#6B7280` (gray) | ○ |

Level calculation:
```ts
function calculateLevel(person: Person): number {
  const msgScore = Math.min(person.message_count / 20, 5);
  const memoryScore = Math.min(person.memory_count * 0.5, 3);
  const groupScore = Math.min(person.mutual_groups * 0.5, 2);
  return Math.ceil(msgScore + memoryScore + groupScore);  // 1–10
}
```

---

## 5. Backend

### 5.1 API routes

```
POST   /api/auth/telegram        Validate Telegram initData
GET    /api/people               List all contacts (paginated)
GET    /api/people/:id           Get person with memories
POST   /api/people               Create person
PATCH  /api/people/:id           Update person
GET    /api/folders              List all folders
POST   /api/folders              Create folder
PATCH  /api/folders/:id          Rename folder
POST   /api/folders/merge        Merge folders
DELETE /api/folders/:id          Delete folder
GET    /api/folders/:id/people   List people in folder
POST   /api/voice/chunk          Receive PCM chunk, return live entity
POST   /api/voice/finalize       Finalize session, save full memory
POST   /api/telegram/sync        Trigger contact sync for user
GET    /api/health               Health check
```

### 5.2 Voice pipeline

```
PCM chunks (Int16Array, 16kHz)
        │
        ▼
  Buffer until 10s or end-of-session
        │
        ▼
  Groq Whisper API  ──►  transcript
        │
        ▼
  Claude claude-sonnet-4-6
  prompt: entity extraction
        │
        ▼
  Structured output:
  {
    name: string | null,
    company: string | null,
    role: string | null,
    topics: string[],
    commitments: string[],  // "follow up on X"
    context: string         // 1-sentence summary
  }
        │
        ▼
  Upsert person in DB
  Create memory record
  Return to G2 app
```

**Claude entity extraction prompt:**
```
You are a social memory assistant. Given this conversation transcript, extract:
1. Any person's name mentioned (other than the user)
2. Their company or organization
3. Their role/profession
4. The main topics discussed (max 3, 2-3 words each)
5. Any commitments or follow-ups mentioned ("I'll send you...", "Let's connect on...")
6. A one-sentence summary of what was discussed

Return JSON only. If you cannot determine a field, return null.
Transcript: {transcript}
```

### 5.3 Role classification prompt

```
Given this person's Telegram profile and conversation patterns, assign exactly one role:
- Builder: developers, engineers, hackers, founders building products
- Trader: crypto traders, DeFi users, market participants
- Creator: designers, artists, content creators, marketers
- Investor: VCs, angels, fund managers, scouts
- Protocol: core contributors to protocols/DAOs, researchers
- Other: doesn't fit the above

Bio: {bio}
Group memberships: {groups}
Message sample (last 10 messages): {messages}

Return JSON: { "role": "Builder", "confidence": 0.85, "reasoning": "..." }
```

### 5.4 Database schema

```sql
-- People (contacts in the knowledge graph)
CREATE TABLE people (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,              -- Recall user who owns this contact
  name        TEXT NOT NULL,
  telegram_id BIGINT,
  telegram_username TEXT,
  role_badge  TEXT DEFAULT 'Other',
  topics      TEXT[] DEFAULT '{}',
  level       INTEGER DEFAULT 1,
  message_count INTEGER DEFAULT 0,
  mutual_groups TEXT[] DEFAULT '{}',
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- Memories (Recall-captured snippets)
CREATE TABLE memories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id   UUID REFERENCES people(id) ON DELETE CASCADE,
  folder_id   UUID REFERENCES folders(id) ON DELETE SET NULL,
  content     TEXT NOT NULL,              -- the captured snippet
  source      TEXT NOT NULL,              -- 'voice' | 'telegram' | 'manual'
  raw_transcript TEXT,                    -- full Whisper transcript
  captured_at TIMESTAMPTZ DEFAULT now()
);

-- Memory folders (grouped by day/event)
CREATE TABLE folders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  name        TEXT NOT NULL,              -- "1/12/2026" or "ETHIndia 2026"
  date_start  DATE NOT NULL,
  date_end    DATE NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- Many-to-many: folders ↔ people
CREATE TABLE folder_people (
  folder_id   UUID REFERENCES folders(id) ON DELETE CASCADE,
  person_id   UUID REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (folder_id, person_id)
);

-- G2 zone assignments (which contact is in which direction)
CREATE TABLE zone_assignments (
  user_id     UUID NOT NULL,
  zone_index  INTEGER NOT NULL,           -- 0–7
  person_id   UUID REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, zone_index)
);
```

### 5.5 Folder merge algorithm

```ts
async function mergeFolders(folderIds: string[], newName: string, userId: string) {
  const folders = await db.query(
    'SELECT * FROM folders WHERE id = ANY($1) AND user_id = $2',
    [folderIds, userId]
  );

  // Create merged folder with combined date range
  const dateStart = min(folders.map(f => f.date_start));
  const dateEnd = max(folders.map(f => f.date_end));
  const merged = await db.query(
    'INSERT INTO folders (user_id, name, date_start, date_end) VALUES ($1, $2, $3, $4) RETURNING id',
    [userId, newName, dateStart, dateEnd]
  );

  // Get all unique people across source folders
  const people = await db.query(
    'SELECT DISTINCT person_id FROM folder_people WHERE folder_id = ANY($1)',
    [folderIds]
  );

  // Associate all people with merged folder
  for (const { person_id } of people.rows) {
    await db.query(
      'INSERT INTO folder_people (folder_id, person_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [merged.rows[0].id, person_id]
    );
  }

  // Reassign memories to merged folder
  await db.query(
    'UPDATE memories SET folder_id = $1 WHERE folder_id = ANY($2)',
    [merged.rows[0].id, folderIds]
  );

  // Delete source folders
  await db.query('DELETE FROM folders WHERE id = ANY($1)', [folderIds]);

  return merged.rows[0];
}
```

---

## 6. Telegram Bot

### 6.1 Contact sync flow

```
User starts bot (/start)
        │
        ▼
Bot sends Mini App launch button
        │
        ▼
User opens Mini App
        │
        ▼
Telegram.WebApp.initData validated on backend
        │
        ▼
Backend fetches user's Telegram contacts via Bot API
(mutual contacts only — contacts who have also started the bot)
        │
        ▼
For each contact:
  - Fetch last 50 messages from mutual groups
  - Send to Claude for role + topic classification
  - Create person record in DB
  - Create today's folder (if not exists), add person
        │
        ▼
Mini App receives populated card grid
```

### 6.2 Bot commands

```
/start      → welcome message + Mini App button
/recall     → open memory vault (Mini App button)
/today      → text summary of today's folder (fallback if Mini App unavailable)
/find <name> → search for a person across all memories
```

---

## 7. Build Timeline (Solo, 4.5 days)

### Day 1 — Nov 25 (today): Foundation
- [ ] Backend scaffold (Hono + Supabase schema + migrations)
- [ ] Telegram Bot setup + Mini App scaffold (React + Vite)
- [ ] Player card component (visual design)
- [ ] Home screen folder grid

### Day 2 — Nov 26: Telegram Mini App core
- [ ] Contact sync (Telegram Bot API → DB)
- [ ] Role classification pipeline (Claude)
- [ ] Folder view (card grid)
- [ ] Card detail bottom sheet
- [ ] Folder rename

### Day 3 — Nov 27: G2 app
- [ ] Even Hub app scaffold
- [ ] IMU yaw tracking + zone detection
- [ ] Card display layer
- [ ] Temple tap → mic → voice capture
- [ ] Connect G2 app to backend (fetch cards by zone)

### Day 4 — Nov 28: Voice pipeline + merge
- [ ] Groq Whisper integration
- [ ] Claude entity extraction
- [ ] Voice → person create/update flow
- [ ] Folder merge UI + backend
- [ ] E2E test: G2 capture → Telegram Mini App shows new memory

### Day 5 — Nov 29: Polish + submission
- [ ] Demo video (3 min max)
- [ ] README setup instructions
- [ ] Edge cases + error states
- [ ] Submit before 23:59

---

## 8. Environment Variables

```
# Backend
ANTHROPIC_API_KEY=
GROQ_API_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
TELEGRAM_BOT_TOKEN=
JWT_SECRET=

# Telegram Mini App (Vite)
VITE_API_URL=
VITE_BOT_USERNAME=
```

---

## 9. Key Technical Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| IMU gyroscope drift over time | High | Recalibration gesture (long press); acceptable for demo |
| Groq Whisper latency >5s | Low | Groq is 10–30× faster than OpenAI; fall back to cached cards if STT is slow |
| Telegram contact sync limited | Medium | Only mutual contacts (both users started bot); demo with pre-seeded test contacts |
| Even Hub WebView audio gaps | Medium | Re-enable `audioControl` on foreground event per SDK docs |
| Cloudflare Worker cold start | Low | Workers warm in <50ms globally |
