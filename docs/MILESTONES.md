# Development Milestones — Recall

**Deadline:** Nov 30, 2026 · 01:29 IST  
**Available time:** ~4.5 days (Nov 25 evening → Nov 29 night)  
**Builder:** Solo (Anton Raj Singh)

---

## Overview

```
M0          M1              M2              M3          M4              M5        M6
Foundation  TG App Static   TG App Live     G2 Display  Full Pipeline   Polish    Submit
   │               │               │              │            │             │        │
Nov 25      Nov 26 EOD      Nov 27 EOD      Nov 28 2PM  Nov 28 EOD      Nov 29    Nov 29
                                                                          EOD      23:59
```

---

## M0 — Foundation
**Target:** Nov 25, end of day  
**Theme:** Everything that needs to exist before you write product code

### Deliverables
- [ ] Repo initialized, docs pushed (done ✓)
- [ ] Telegram Bot registered via @BotFather — token saved
- [ ] Supabase project created — connection string saved
- [ ] Database schema deployed (`people`, `memories`, `folders`, `folder_people`, `zone_assignments`)
- [ ] Backend skeleton running locally (Hono or Express, health endpoint returning 200)
- [ ] Telegram Mini App scaffold deployed to Vercel (blank React app, `Telegram.WebApp.ready()` wired)
- [ ] Even Hub simulator installed (`npm install -g @evenrealities/evenhub-simulator`)

### Go / No-Go
You can hit https://your-api.vercel.app/api/health and get `{ ok: true }`.  
You can open the Mini App via Telegram and see a blank screen (no crash).

---

## M1 — Telegram Mini App: Static
**Target:** Nov 26, end of day  
**Theme:** The full visual UI working on mock data. Design is locked. No real data yet.

### Deliverables
- [ ] Player card component — name, role badge, level, topics, memory snippet
- [ ] Role badge color system implemented (Builder/Trader/Creator/Investor/Protocol/Other)
- [ ] Home screen — folder grid (2-column, date folders)
- [ ] Folder view — card grid (2–3 column)
- [ ] Card detail — bottom sheet with full profile, stats, timeline
- [ ] Folder rename — long press → input → save
- [ ] Merge selection UI — long press → multi-select → Merge button
- [ ] Merge animation — folders collide and form one
- [ ] All routes connected and navigable
- [ ] Dark theme matches Telegram aesthetic
- [ ] Telegram.WebApp haptics on all interactions

### Mock data shape
```ts
const mockPeople = [
  { name: "Megh Vyas", telegram_username: "MeghVyas3132", role_badge: "Builder",
    level: 7, topics: ["supabase", "design", "hackathons"],
    latest_memory: "building Recall together, ETHIndia 2026" },
  ...
]
```

### Go / No-Go
You can open the Mini App, see a folder grid, tap into a folder, see player cards, tap a card and see the full profile. The merge animation plays. Everything looks good on a phone screen. No real data needed yet.

---

## M2 — Telegram Mini App: Live
**Target:** Nov 27, end of day  
**Theme:** Real data flowing. Real Telegram contacts generating real player cards.

### Deliverables
- [ ] Telegram Bot `/start` handler — sends Mini App launch button
- [ ] `initData` validation on backend (Telegram's HMAC check)
- [ ] Contact sync endpoint — fetch mutual Telegram contacts, store in DB
- [ ] Claude role classification pipeline — given bio + group names → role badge + topics
- [ ] Today's folder auto-created when first contact is synced
- [ ] Mini App loads real data from backend (not mock)
- [ ] Folder rename + merge persist to DB
- [ ] People who appear in both merged folders get unified profile

### New backend routes needed
```
POST /api/auth/telegram      (validate initData)
POST /api/telegram/sync      (sync contacts for user)
GET  /api/folders            (list folders)
POST /api/folders/merge      (merge + rename)
PATCH /api/folders/:id       (rename)
GET  /api/people             (list all contacts)
GET  /api/people/:id         (get one with memories)
```

### Go / No-Go
Open the Mini App with your real Telegram account. See real contacts as player cards with AI-generated role badges and topics. Create two date folders, merge them, rename to "Test Event". The merged card shows memories from both source folders.

---

## M3 — G2 App: Display Layer
**Target:** Nov 28, 2:00 PM  
**Theme:** The spatial experience working in the simulator. No voice yet. Cards surface when you change direction.

### Deliverables
- [ ] Even Hub app scaffold (`app.json`, `index.html`, `main.js`)
- [ ] IMU control wired — `imuControl(true, 'slow')` + event listener
- [ ] Yaw accumulation from gyroscope deltas
- [ ] 6-zone detection (60° per zone, ±10° dead zone)
- [ ] Calibration on double-tap — sets 0° baseline
- [ ] Card renderer — produces G2-formatted HTML from person object
- [ ] Zone → person mapping fetched from backend on app load
- [ ] Card surfaces when zone changes, dismisses when zone has no assignment
- [ ] Idle state display (compass arc showing zone labels)
- [ ] "Building..." state for empty zones

### Display states
```
Idle:         ←  MEGH  ·  —  ·  RYAN  →
                         ↑

Card active:  ╔══════════════════════╗
              ║  MEGH VYAS           ║
              ║  @MeghVyas3132       ║
              ...

Building:     ● SCANNING...
              "LayerZero team"
              nod to save
```

### Go / No-Go
Open the Even Hub simulator. Simulate IMU left/right → different cards surface. Contacts assigned to zones show correct cards. Unassigned zones show idle state. No voice needed yet.

---

## M4 — Full Pipeline
**Target:** Nov 28, end of day  
**Theme:** End-to-end working. Capture on G2 → memory appears in Telegram Mini App.

### Deliverables
- [ ] Temple tap → mic opens on G2 (`audioControl` wired)
- [ ] PCM audio streamed to backend in 2-second chunks
- [ ] Groq Whisper STT processing audio chunks
- [ ] Claude entity extraction on transcript
- [ ] Voice pipeline returns live entity snippets to G2 (shown in "Building..." card)
- [ ] Nod gesture saves person to knowledge graph
- [ ] New person appears in today's folder in Telegram Mini App
- [ ] Existing person: new memory added to their card
- [ ] Zone assignment: saved person auto-assigned to their capture zone

### The golden path (must work for demo)
```
1. Open G2 app in simulator
2. Face an empty zone
3. Simulate voice: "Hi, I'm Ryan from LayerZero, working on v3"
4. Card shows: ● BUILDING... "LayerZero" "v3"
5. Nod to save
6. Open Telegram Mini App
7. Today's folder → new card: Ryan, Protocol, LayerZero, v3
```

### Go / No-Go
The golden path above works end-to-end without manual intervention. Card in Telegram reflects what was said on G2 within 10 seconds.

---

## M5 — Polish
**Target:** Nov 29, end of day  
**Theme:** Everything that makes it look finished. Error states. Edge cases. Demo-ready.

### Deliverables
- [ ] Loading states on all async operations (skeleton cards, spinners)
- [ ] Error states — offline fallback, STT failure, API timeout
- [ ] Empty states — no folders yet, no cards in folder, no memories on card
- [ ] Telegram Mini App responsive on all phone sizes
- [ ] G2 card truncation — long names, long topics handled gracefully
- [ ] Demo seed data seeded in DB (3–4 realistic player cards, 2 folders, 1 merged event)
- [ ] `Set direction` button on card detail → assigns to G2 zone
- [ ] Search working in Telegram Mini App
- [ ] README updated with actual setup instructions

### Nice-to-have (only if core is solid)
- [ ] Share card button (copy link or share via Telegram)
- [ ] Export folder as text summary (useful for VC/judge persona)
- [ ] Animated level-up when a person reaches a new level

### Go / No-Go
Run through the demo script below. No crashes, no blank screens, no confusing states.

---

## M6 — Submission
**Target:** Nov 29, 23:59 IST (30 min buffer before deadline)  
**Theme:** Ship it.

### Deliverables
- [ ] Demo video recorded (max 3 min) — see script below
- [ ] README has: what it is, how to run, what was built fresh vs existing
- [ ] GitHub repo public, all code pushed
- [ ] DoraHacks submission form filled: Track 01 (Primary) + Track 04 (Secondary)
- [ ] Submitted

---

## Demo Script (3 min)

| Time | Scene | What's shown |
|---|---|---|
| 0:00–0:15 | Hook | "54 teams. All showing Telegram messages on a display. We did something different." |
| 0:15–0:40 | G2 spatial | Face right → Megh's card surfaces. Face left → Ryan's card. Face center → new person building live. |
| 0:40–1:10 | Capture flow | Simulate voice input → snippets appear live → nod → "saved" confirmation |
| 1:10–1:50 | Telegram Mini App | Open app → folder grid → today's folder → Megh's full card with memories → Ryan's fresh card from G2 |
| 1:50–2:20 | Merge | Select 2 folders → Merge → rename "ETHIndia 2026" → merged folder with unified profiles |
| 2:20–2:45 | The differentiator | "Nobody else used the IMU. Nobody else combined spatial display with Telegram memory. This is Recall." |
| 2:45–3:00 | Close | App name + tagline |

---

## Fallback Priority (if running out of time)

If a milestone slips, cut in this order — keeping the demo intact:

1. **Cut first:** Voice pipeline (M4) → demo with pre-seeded data only. The Telegram Mini App + G2 spatial display still demos perfectly.
2. **Cut second:** Folder merge animation → keep merge functionality, just no animation.
3. **Cut third:** Contact sync from Telegram → use seed data seeded manually.
4. **Never cut:** G2 spatial display (M3) + Telegram player card grid (M1). These are the two demo moments that judges haven't seen.
