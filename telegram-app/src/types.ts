// Shapes returned by the Recall backend, /api/app/* (see backend/src/services/vault.ts and routes/miniapp.ts).

export type RoleBadge = 'Builder' | 'Trader' | 'Creator' | 'Investor' | 'Protocol' | 'Other'
export type ConsentStatus = 'private' | 'pending' | 'approved' | 'edited'

export interface Person {
  id: string
  name: string
  telegram_username?: string
  role_badge: RoleBadge
  company?: string
  email?: string
  /** A connected Recall user: notes about them go out as receipts. */
  linked: boolean
  avatar_url?: string
  /** Their Telegram bio, read when they connected. */
  bio?: string
  topics: string[]
  latest_memory?: string
  latest_status?: ConsentStatus
  open_you_owe: number
  open_they_owe: number
  connected_via: 'qr' | 'calendar' | 'voice'
  created_at: string
}

export interface Memory {
  id: string
  content: string
  consent_status: ConsentStatus
  edited_by_name?: string
  captured_at: string
}

export interface Commitment {
  id: string
  who: 'me' | 'them'
  what: string
  due_at?: string
  status: 'open' | 'done' | 'dropped'
}

export interface PersonDetail extends Person {
  memories: Memory[]
  /** Notes deleted at the person's request (only the count is kept). */
  removed_count: number
  commitments: Commitment[]
}

export interface Folder {
  id: string
  name: string
  date_start: string
  date_end: string
  people: Person[]
  created_at: string
}

export interface Me {
  id: string
  name: string
  username?: string
  tz: string
  google_connected: boolean
  google_email?: string
  google_connect_url?: string
  /** Public Glass Status page — what the QR encodes. */
  status_url: string
  /** t.me/<bot>?start=c_<code> */
  connect_url: string
  bot_username: string
  ledger: { entries: number; ok: boolean; brokenAt?: number }
  demo: boolean
}

export interface Item {
  what: string
  due_at?: string
}

export interface SameCard {
  id: string
  status: 'proposed' | 'locked'
  side: 'a' | 'b'
  other_name: string
  you_owe: Item[]
  they_owe: Item[]
  locked_by_you: boolean
  locked_by_them: boolean
  follow_up?: string
  /** Web link for someone not on Recall (side A only). */
  link?: string
  created_at: string
}

export interface Receipt {
  id: string
  owner_name: string
  status: 'sent' | 'approved' | 'edited' | 'deleted'
  content: string | null
  sent_at: string
  they_owe_you: Item[]
  you_owe_them: Item[]
}

export interface RemembersMe {
  person_id: string
  owner_name: string
  owner_username?: string
  connected_at: string
  memories: { id: string; content: string; consent_status: ConsentStatus; captured_at: string }[]
  they_owe_you: Item[]
  you_owe_them: Item[]
}
