export interface User {
  id: string
  telegramId?: number
  telegramUsername?: string
  displayName: string
  googleEmail?: string
  googleTokensEnc?: string
  tz: string
  /** Opaque token for the public Glass Status page (QR). */
  statusToken: string
  createdAt: string
}

export interface Device {
  id: string
  userId?: string
  tokenHash: string
  pairingCode?: string
  pairingExpiresAt?: string
  pairedAt?: string
}

export interface Person {
  id: string
  ownerUserId: string
  displayName: string
  email?: string
  company?: string
  roleBadge?: string
  telegramUsername?: string
  /** Set when the person is a Recall user who connected (consent). */
  linkedUserId?: string
  connectedVia: 'qr' | 'calendar' | 'voice'
  createdAt: string
}

export type ConsentStatus = 'private' | 'pending' | 'approved' | 'edited'

export interface Memory {
  id: string
  ownerUserId: string
  personId: string
  eventId?: string
  content: string
  topics: string[]
  consentStatus: ConsentStatus
  createdAt: string
}

export interface Commitment {
  id: string
  ownerUserId: string
  personId?: string
  eventId?: string
  who: 'me' | 'them'
  what: string
  /** Verbatim words from the wearer that back this commitment. */
  quote: string
  dueAt?: string
  status: 'open' | 'done' | 'dropped'
  createdAt: string
}

export type ActionType = 'push' | 'late_note' | 'move_to'
export type ActionStatus = 'pending' | 'done' | 'undone' | 'failed' | 'expired'

export interface Action {
  id: string
  userId: string
  type: ActionType
  eventId: string
  /** What will be / was done: new times, or the note to send. */
  payload: Record<string, unknown>
  /** How to reverse it (original times + etag, or draft id). */
  reversePayload?: Record<string, unknown>
  status: ActionStatus
  createdAt: string
  executedAt?: string
  undoneAt?: string
  undoDeadline?: string
}

export interface SameCardItem {
  owner: 'a' | 'b'
  what: string
  dueAt?: string
}

export interface SameCard {
  id: string
  meetingEventId?: string
  userA: string
  /** Person record (in A's vault) of the other side. */
  personId: string
  /** Set when the other side is a linked Recall user. */
  userB?: string
  items: SameCardItem[]
  lockedAAt?: string
  lockedBAt?: string
  status: 'proposed' | 'locked'
  followUps?: { a: string; b: string }
  createdAt: string
}

export interface LedgerEntry {
  userId: string
  seq: number
  ts: string
  type: string
  data: Record<string, unknown>
  prevHash: string
  hash: string
}

export interface Store {
  // users & devices
  createUser(u: Omit<User, 'id' | 'createdAt'>): Promise<User>
  getUser(id: string): Promise<User | undefined>
  getUserByTelegramId(telegramId: number): Promise<User | undefined>
  getUserByStatusToken(token: string): Promise<User | undefined>
  updateUser(id: string, patch: Partial<User>): Promise<User>
  createDevice(d: Omit<Device, 'id'>): Promise<Device>
  getDeviceByTokenHash(hash: string): Promise<Device | undefined>
  getDeviceByPairingCode(code: string): Promise<Device | undefined>
  updateDevice(id: string, patch: Partial<Device>): Promise<Device>

  // people & memory
  createPerson(p: Omit<Person, 'id' | 'createdAt'>): Promise<Person>
  getPerson(id: string): Promise<Person | undefined>
  listPeople(ownerUserId: string): Promise<Person[]>
  createMemory(m: Omit<Memory, 'id' | 'createdAt'>): Promise<Memory>
  listMemories(ownerUserId: string, personId: string): Promise<Memory[]>
  createCommitment(c: Omit<Commitment, 'id' | 'createdAt'>): Promise<Commitment>
  listCommitments(ownerUserId: string, filter?: { personId?: string; eventId?: string; status?: Commitment['status'] }): Promise<Commitment[]>

  // actions
  createAction(a: Omit<Action, 'id' | 'createdAt'>): Promise<Action>
  getAction(id: string): Promise<Action | undefined>
  updateAction(id: string, patch: Partial<Action>): Promise<Action>

  // same card
  createSameCard(s: Omit<SameCard, 'id' | 'createdAt'>): Promise<SameCard>
  getSameCard(id: string): Promise<SameCard | undefined>
  updateSameCard(id: string, patch: Partial<SameCard>): Promise<SameCard>

  // ledger (append-only)
  appendLedger(e: LedgerEntry): Promise<void>
  lastLedger(userId: string): Promise<LedgerEntry | undefined>
  listLedger(userId: string): Promise<LedgerEntry[]>
}
