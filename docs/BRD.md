# Business Requirements Document — Recall

**Version:** 1.0  
**Date:** November 25, 2026  
**Hackathon:** Heads Up: Even Realities Hackathon (Nov 23–29, 2026)  
**Author:** Anton Raj Singh

---

## 1. Executive Summary

Recall is a spatial social memory layer for Even Realities G2 and Telegram. It captures the people you meet — when you face them physically, their context surfaces on your G2 lens in real-time. All memories are organized visually in a Telegram Mini App as player cards and event folders.

This document establishes the business case for building Recall: the market opportunity it addresses, its positioning against existing solutions, the competitive differentiation it delivers, and the hackathon prize strategy it enables.

---

## 2. The Opportunity

### 2.1 The smart glasses moment

Smart glasses have failed commercially for a decade because they solved the wrong problem. Google Glass put a camera on your face. Meta Ray-Ban put speakers in your ears. Neither answered the question users actually have: *what can this do that my phone cannot?*

The answer is **ambient, hands-free context**. The only experience that is genuinely better on a wearable display than on a phone is one that surfaces information at the exact moment it's needed, without requiring the user to reach, tap, or look away. Social context — who is this person, what did we talk about, what do we share — is the highest-value ambient context in human interaction.

Even Realities G2 is the first smart glasses product that gets the form factor right: lightweight, fashionable, socially acceptable. The hardware is ready. The software layer for social intelligence doesn't exist yet.

### 2.2 Market context

| Market | Size (2026) | CAGR |
|---|---|---|
| Smart glasses & AR wearables | ~$6.2B | 28% |
| Personal AI assistants (consumer) | ~$12B | 35% |
| CRM & professional networking tools | ~$8B | 14% |
| Telegram Mini App ecosystem | Nascent | Hypergrowth |

Recall sits at the intersection of all four. It's a consumer product with a professional use case, powered by AI, built on the fastest-growing messaging platform's developer ecosystem.

### 2.3 Telegram as the distribution layer

Telegram has 950M+ monthly active users. The Mini Apps ecosystem — launched in 2022 and accelerating through 2026 — has proven that users will transact, play, and work inside Telegram. The key insight: Telegram is where your contacts already live. Building a social memory product on top of an existing contact graph is dramatically easier than starting from scratch. Recall doesn't ask users to migrate their relationships — it enriches the ones they already have.

---

## 3. Problem Statement

### 3.1 The professional networking problem

The average person attends 15–30 professional events per year. At each event, they meet 30–80 new people. Within 72 hours, they've retained meaningful context for fewer than 10% of those interactions. The contacts are in their phone. The context is gone.

This is not a motivation problem. People want to remember. It's an **interface problem** — existing tools require active capture at exactly the wrong moment (mid-conversation), on exactly the wrong device (a phone that signals disengagement).

### 3.2 The relationship maintenance problem

Weak ties — acquaintances, contacts from past events, collaborators from one project — are the most valuable professional relationships and the hardest to maintain. When someone resurfaces six months later, the context window is gone. The interaction starts cold.

The cost: missed opportunities, awkward re-introductions, relationships that should compound but don't.

### 3.3 Why existing solutions fail

No existing product solves this end-to-end:

| Product | Capture | Context | Wearable | Spatial | Telegram |
|---|---|---|---|---|---|
| **Recall** | Ambient + Telegram | Full graph | G2 | **Yes** | **Yes** |
| Omi pendant | Always-on voice | Transcripts | No display | No | No |
| Limitless clip | Always-on voice | Transcripts | No display | No | No |
| Rewind (Mac) | Screen + mic | Local search | No | No | No |
| Notion / Notes | Manual | Manual | No | No | No |
| Contacts apps | Manual | None | No | No | No |
| LinkedIn | Manual + network | Professional only | No | No | No |

The closest competitor — Omi — captures ambient audio and builds a knowledge graph. It has no display. The context lives on a phone app the user has to open. Recall is what happens when you give Omi a G2 as its display layer and Telegram as its social layer.

---

## 4. Solution Positioning

### 4.1 Positioning statement

For web3 builders, investors, and professionals who attend events and need to maintain a growing network, **Recall is the first spatial social memory layer** that surfaces relationship context on a wearable display at the exact moment it's needed, with a visual memory vault that lives where your relationships already do — Telegram.

Unlike passive voice recorders (Omi, Limitless) that capture everything and surface nothing, and unlike manual tools (Notion, contacts apps) that require effort at the wrong time, Recall is **ambient, spatial, and instant**.

### 4.2 The three differentiators

**1. Spatial context, not list context**

Every existing memory tool is a list. Scroll, search, find. Recall is spatial — the people in your life exist in the directions around you. This is not a UX preference; it's a paradigm shift. Spatial memory is how humans naturally recall relationships ("I met her on my left at the coffee table"). Recall mirrors that.

**2. The player card format**

A contact card is sterile. A player card is a person. Role badge, level, topics, stats, memories — a card that communicates who someone is in 3 seconds. Combined with the visual folder structure in the Telegram Mini App, Recall turns your social graph from a contact list into a living memory vault. The closest analogy: a Pokédex for the people in your life.

**3. Memory by experience, not by date**

No other product lets you organize memories by experience. `1/12/2026` and `2/12/2026` are just dates. `ETHIndia 2026` is a chapter. The folder merge feature is a small UI gesture with large psychological weight — it lets users think about their social memory the way they actually think about their life: in terms of experiences, events, chapters, not calendar days.

---

## 5. Hackathon Strategy

### 5.1 Track eligibility analysis

The hackathon has four tracks and one special prize:

| Track | Our integration | Strength |
|---|---|---|
| **01 · Messaging & News** | Telegram Mini App as full memory vault surface | **Primary — this is the product** |
| 04 · AI Assistants & Work | Claude for entity extraction, role classification | Secondary — genuine AI integration |
| Special: Best Telegram | Telegram as core surface, not an afterthought | Eligible — $1,000 |

**Why Track 01 is the right primary:**
- Telegram is not an add-on to Recall — it's the main interface where users spend time with their memories
- The Mini App is the visually rich, design-forward surface that will impress judges
- 90% of Track 04 submissions (most of the 54) ignore Telegram entirely — Track 01 is less crowded

### 5.2 Prize ceiling

A project can win one cash prize (the highest). But the Best Telegram prize is separate:

| Prize | Amount | Path |
|---|---|---|
| Grand Prize | $2,000 + 2 pairs G2 | Win overall (all tracks compete) |
| Track 01 — 1st place | $1,250 + 1–2 pairs G2 | Win Messaging & News track |
| Best Telegram Integration | $1,000 | Best Telegram use, any track |
| **Maximum realistic ceiling** | **$3,250 + G2 pairs** | Track win + Telegram special |

### 5.3 Judging criteria alignment

| Criterion | Weight | Recall's position |
|---|---|---|
| Usefulness on G2 | 30% | **Strong** — solves a real pain felt by every event attendee. Demonstrates in 10 seconds. |
| Read and write | 25% | **Strong** — nod to save (write), card surfaces (read), voice to reply (write). Every interaction is 1 gesture. |
| Technical execution | 20% | **Medium** — IMU + voice pipeline is genuinely novel. Risk: solo build. |
| UX for display and voice | 15% | **Strong** — card format is native to the monochrome display. Player card language is immediately legible. |
| Business potential | 10% | **Strong** — clear persona, Telegram distribution, post-hackathon roadmap exists. |

**Projected total score:** High — the top two criteria (55% combined) are where Recall wins most clearly.

### 5.4 The demo moment

A 3-minute demo video should follow this structure:

**0:00–0:20** — The problem. 30 seconds of real footage from an event. Names forgotten. Notes never taken. Cards exchanged but never followed up.

**0:20–1:00** — G2 experience. Walk into a room, face right → card surfaces. Face left → different card. Face forward → new person building in real time. Nod to save. No phone, no hands, no effort.

**1:00–2:00** — Telegram Mini App. Open the app. See today's folder auto-generated. Card grid of everyone met today. Tap a card → full profile, Recall snippet, last Telegram messages. Rename the folder. Demo the merge.

**2:00–2:30** — The spatial angle. Nobody else used the IMU. Show the head-turning → card-surfacing as a full-screen interaction. The differentiator is visual and undeniable.

**2:30–3:00** — Close. One line: "Every person you meet, remembered. Every conversation, organized. Without ever picking up your phone."

---

## 6. Competitive Moat (Post-Hackathon)

If Recall is developed beyond the hackathon, the defensibility comes from three sources:

**1. The knowledge graph compounds**  
Every person added, every memory captured, every folder merged makes the product more valuable to its user. This is a classic data moat — the graph after one year of ETHIndia, DevCon, and ETHGlobal is worth something that a new user cannot replicate by switching tools.

**2. Telegram distribution**  
The Mini App is shared between users when they meet — "open Recall to add me." The product grows through the same mechanism by which relationships are formed. Network effects are native to the product, not bolted on.

**3. G2 exclusivity window**  
The Even Realities G2 developer ecosystem is nascent. Building the definitive social memory app now — before the platform is crowded — creates a first-mover advantage that is worth more than any technical feature.

---

## 7. Risks and Mitigations

| Risk | Business impact | Mitigation |
|---|---|---|
| Privacy concerns (ambient audio) | High — could kill adoption | v1 uses manual trigger only. Future versions: local STT processing, explicit consent per session, nothing stored raw. |
| Telegram API limitations on contact access | Medium — limits card generation | Mutual contacts only (both users started bot). Clear enough for demo; grows naturally as adoption grows. |
| G2 hardware supply constraint | Low — hackathon uses simulator | Demo entirely in simulator; judges understand. |
| Solo build scope risk | Medium — may not finish all features | Priority stack: Telegram Mini App first (most demo value), G2 second, voice pipeline third. |

---

## 8. Future Roadmap

| Version | Timeline | Key addition |
|---|---|---|
| v1 — Hackathon | Nov 2026 | Core: G2 spatial cards + Telegram Mini App + manual capture |
| v2 — Post-hackathon | Q1 2027 | Always-on ambient Recall + real-time entity extraction |
| v3 — Platform | Q2 2027 | Multi-device (AirPods, Vision Pro) + iOS companion app |
| v4 — Enterprise | Q3 2027 | Team shared memory folders for sales, recruiting, BD |
| v5 — Ecosystem | Q4 2027 | Open API: third-party integrations (Notion, Linear, Calendly) |

The enterprise angle — sales reps who meet 50 prospects at a conference, recruiters who interview 30 candidates in a day, BD leads who need to maintain 200 weak ties — represents a defensible B2B revenue stream with willingness to pay that consumer users don't have.
