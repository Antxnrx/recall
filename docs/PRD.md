# Product Requirements Document — Recall

**Version:** 1.0  
**Date:** November 25, 2026  
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)  
**Author:** Anton Raj Singh

---

## 1. Vision

Recall turns your Even Realities G2 into a spatial social memory layer. The people in your life exist in the space around you — face them and their context surfaces on your lens. Every conversation is captured, every person is remembered, and your entire social memory lives visually inside Telegram as a collection of player cards organized by the experiences that brought you together.

**One line:** You'll never forget a person, a conversation, or a connection again.

---

## 2. Problem

### 2.1 The forgetting problem

We meet dozens — sometimes hundreds — of people at events, conferences, and hackathons. Within 48 hours, we've forgotten the names, contexts, and conversations from 90% of those interactions. The ones we remember are only the ones we were lucky enough to follow up with immediately.

### 2.2 The access problem

Even when we do capture context (a note in Notion, a screenshot of a LinkedIn), retrieving it at the right moment is impossible. When you're standing in front of someone at a follow-up event, you're not pulling out your phone to search for their name in your notes. The context arrives too late or not at all.

### 2.3 The interface problem

Existing memory and contacts tools are built for desks, not for the moment of connection. They require active effort — opening an app, typing, categorizing — at exactly the wrong time (mid-conversation). The friction ensures most people simply don't use them.

### 2.4 What doesn't exist

No product today:
- Captures social context passively in the background
- Surfaces it spatially on a wearable display at the moment it's needed
- Organizes memories visually by the experiences that created them
- Integrates with the messaging platform where those relationships continue (Telegram)

---

## 3. Solution Overview

Recall is a two-surface product sharing one knowledge graph.

### Surface 1: G2 Even Hub app (the capture + display layer)

The app runs in the background as you go about your day. When you face someone, the G2 IMU detects your head direction and surfaces their player card on the monochrome display. If they're in your Telegram, the card shows their history with you. If they're new, Recall starts building their card live from ambient audio. When the conversation ends, you nod to save.

### Surface 2: Telegram Mini App (the memory vault)

A visual web app accessible from inside Telegram. Every person you've met is a player card — name, role badge, topics, Recall-captured snippets. Cards live inside memory folders: one folder per day, auto-named by date. When you attend a two-day event, you merge the folders and rename them. `1/12/2026` + `2/12/2026` becomes `ETHIndia 2026`. People who appeared on both days have their profiles unified.

---

## 4. User Personas

### 4.1 The Event Builder
**Who:** Web3 developer attending hackathons, conferences, side events 3–5× per month  
**Pain:** Meets 40–80 people per event, can barely remember half of them 72 hours later  
**Moment:** Standing at a networking mixer, recognizes someone from a previous event but can't place them  
**How Recall helps:** Faces them → card surfaces → "ETHGlobal, Nov 2026, building zkVM, follow up on audit"

### 4.2 The Investor / Judge
**Who:** VC partner or hackathon judge reviewing 20–50 pitches in a day  
**Pain:** Every team blurs into the next by the final round; notes are scattered  
**Moment:** A founder follows up 3 weeks later and they can't connect the face to the pitch  
**How Recall helps:** Each founder is a card; the memory folder for the event holds every interaction; the conversation is timestamped and searchable

### 4.3 The Serial Networker
**Who:** Community builder, BD person, founder — relationships are their business  
**Pain:** Maintains hundreds of weak ties; needs to remember context fast when someone resurfaces  
**Moment:** Old contact slides into Telegram DMs — no memory of who they are or what they discussed  
**How Recall helps:** Telegram Mini App — open their card before replying, full context instant

---

## 5. Feature Requirements

### 5.1 G2 Even Hub App

#### F-G2-01: IMU Direction Tracking
- App reads gyroscope yaw via `imuControl(true, 'slow')`
- On first launch: user calibrates by looking straight ahead and double-tapping temple → sets 0° baseline
- Head rotation mapped to direction zones (6–8 zones of 45–60° each)
- Dead zone of ±10° between zones prevents card flickering
- Recalibration available via long press on temple

#### F-G2-02: Player Card Display
- When head enters a zone with an assigned contact, their card surfaces within 150ms
- Card layout (42-col × ~8-line monochrome):
  ```
  ╔══════════════════════╗
  ║  NAME SURNAME        ║
  ║  @telegram_handle    ║
  ║  ────────────────    ║
  ║  ROLE BADGE · LVL N  ║
  ║  topic · topic · +1  ║
  ║  ────────────────    ║
  ║  "last memory snip"  ║
  ╚══════════════════════╝
  ```
- Card auto-dismisses when head leaves the zone
- Smooth fade in/out transition (~150ms)

#### F-G2-03: Voice Interaction
- Double temple tap → opens mic
- Audio streamed to backend → Whisper STT → response displayed on card
- Supported voice actions: "Who is this?", "What did we talk about?", "Reply to their last message"
- Temple tap to end → mic closes

#### F-G2-04: Manual Recall Capture
- Double tap on temple (when no card is active) → "capturing..." indicator
- Records 60 seconds of ambient audio
- Backend: Whisper STT → Claude extracts entity, topics, commitments
- Surfaces: "Saved to [Name]" or "New person created" confirmation
- Nod to confirm, shake to discard

#### F-G2-05: New Person Card (live build)
- When facing a direction with no assigned contact and ambient audio is detected
- Display shows building indicator with live snippets as they're extracted:
  ```
  ╔══════════════════════╗
  ║  ● BUILDING...       ║
  ║  ────────────────    ║
  ║  "LayerZero team"    ║
  ║  "ships in March"    ║
  ║                      ║
  ║  nod to save         ║
  ╚══════════════════════╝
  ```
- Nod → creates new person card → assigned to that direction zone

#### F-G2-06: Zone Assignment
- Contacts assigned to direction zones manually from Telegram Mini App
- Or auto-assigned: when a new person is saved via Recall, they're associated with the direction zone they were captured in
- Up to 8 active zones simultaneously

---

### 5.2 Telegram Mini App

#### F-TG-01: Bot Entry Point
- `/start` → opens Mini App or sends welcome with launch button
- `/recall` → opens memory vault
- Telegram contact sync: on first launch, bot requests permission to access mutual contacts

#### F-TG-02: Home Screen — Memory Folders
- Grid layout of folder cards (2-column)
- Each folder card shows:
  - Event name (or date if unnamed)
  - Date range
  - People count
  - Stacked avatar thumbnails (max 4 visible + overflow count)
- Folders sorted by most recent first
- Folders auto-created daily by backend when new memories are captured

#### F-TG-03: Folder View — Player Card Grid
- Grid of player cards for everyone in that folder (2–3 column)
- Each card shows: avatar, name, role badge, 1-line topic summary
- Tap → opens full card detail (bottom sheet)
- Filter by role badge (Builder, Trader, Creator, Investor, Protocol)

#### F-TG-04: Player Card Detail
- Full profile bottom sheet (slides up)
- Sections:
  - **Header:** avatar, name, Telegram username, mutual groups count
  - **Role badge + level:** Builder · Lv 6 (level based on interaction depth)
  - **Topics:** top 3, generated by Claude from message history + Recall captures
  - **Stats:** message count, avg response time, shared groups
  - **Recall memories:** timeline of captured snippets, most recent first
  - **Telegram history:** last 3 messages from your DM or shared groups
- Action buttons: Open Telegram DM · Set direction (assign to G2 zone) · Edit

#### F-TG-05: Folder Rename
- Long press on folder → rename
- Text input → save → folder name updated everywhere

#### F-TG-06: Folder Merge
- Long press on folder → "Select for merge"
- Select one or more other folders → "Merge"
- Rename prompt appears
- Merge behavior:
  - New merged folder created with given name
  - Date range = earliest start to latest end
  - People appearing in multiple source folders: profiles unified (memories combined, stats summed)
  - Source folders deleted after merge
- Merge animation: folder cards slide toward each other and collapse

#### F-TG-07: Contact Sync
- On first open: sync Telegram contacts who also use the bot
- For each mutual contact: fetch last 50 messages from DMs → Claude generates role + topics
- Background re-sync every 24h
- Manual sync button in settings

#### F-TG-08: Search
- Search bar across all cards (name, username, topics, memory snippets)
- Instant filter as user types

---

### 5.3 Backend Services

#### F-BE-01: Voice Processing Pipeline
- Accepts raw PCM audio from G2 app
- Whisper STT → transcript
- Claude extracts: person name, company, role, topics, action items, meeting context
- Creates or updates person record in knowledge graph
- Returns structured card data to G2 app

#### F-BE-02: Role Classification
- Claude prompt: given Telegram bio, group memberships, message history → assign one of: Builder, Trader, Creator, Investor, Protocol, Other
- Run on contact sync and updated when new memories are added

#### F-BE-03: Knowledge Graph API
- REST API consumed by both G2 app and Telegram Mini App
- Full CRUD for people, memories, folders
- Merge endpoint handles deduplication logic

---

## 6. User Stories

| ID | As a... | I want to... | So that... |
|---|---|---|---|
| US-01 | event attendee | face someone and see their context | I can pick up the conversation without awkward "remind me who you are" |
| US-02 | event attendee | have new people's context built live as I talk to them | I don't have to do anything to capture it |
| US-03 | event attendee | nod to save a new person at the end of a conversation | the capture is intentional and private |
| US-04 | Telegram user | see everyone I met today as player cards | I have a visual record that's easy to browse |
| US-05 | Telegram user | merge two days of ETHIndia into one folder | my memory is organized by experience, not just date |
| US-06 | Telegram user | tap a card and see the full context | before replying to a message I remember exactly who they are |
| US-07 | G2 user | calibrate which direction each person is in | the right card surfaces when I face them |
| US-08 | Telegram user | search across all my cards | I can find someone fast even if I don't remember when I met them |

---

## 7. Non-Functional Requirements

- **Latency:** Card should surface within 150ms of entering a direction zone
- **Voice processing:** STT + entity extraction should complete in under 5 seconds
- **Offline:** G2 app should show cached cards when offline; Telegram Mini App degrades gracefully
- **Privacy:** No ambient audio stored raw — only the extracted structured data. Users own their data.
- **Security:** No secrets in client apps. All API calls routed through backend.
- **Display:** All text must render legibly at 576×288 monochrome green. Max 42 columns per line.

---

## 8. Out of Scope (v1)

- Always-on ambient audio (continuous background capture)
- Camera-based facial recognition or identification
- Shared/team memory folders
- Native iOS or Android app
- Push notifications from G2 when someone you know is nearby
- Real-time GPS-based presence detection

---

## 9. Success Metrics

**Hackathon:**
- Reach finals (top 10 of 54 submissions)
- Win Track 01 (Messaging & News) or Best Telegram Integration ($1,000)
- Judge quote: "nobody else used the IMU"

**Product (post-hackathon):**
- 80% of users open the Telegram Mini App within 24h of a new capture
- Users accurately recall context for 90%+ of people in their vault
- Average folder merge happens within 48h of a multi-day event
