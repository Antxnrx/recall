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
  /** Opaque code in the user's connect link: t.me/<bot>?start=c_<code>. */
  connectCode: string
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
  /** Telegram profile photo as a data: URL (served to the Mini App via a signed /p/ link). */
  photoUrl?: string
  /** Telegram bio, read when they connected. */
  bio?: string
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
  /** Set when the subject corrected the note from their receipt. */
  editedByName?: string
  createdAt: string
}

export interface Commitment {
  id: string
  ownerUserId: string
  personId?: string
  /** The note this commitment came from (deleted with it). */
  memoryId?: string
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

export interface Folder {
  id: string
  ownerUserId: string
  name: string
  /** YYYY-MM-DD in the owner's timezone. */
  dateStart: string
  dateEnd: string
  createdAt: string
}

export interface Receipt {
  id: string
  memoryId?: string
  ownerUserId: string
  subjectUserId: string
  status: 'sent' | 'approved' | 'edited' | 'deleted'
  sentAt: string
  actedAt?: string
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
  getUserByConnectCode(code: string): Promise<User | undefined>
  updateUser(id: string, patch: Partial<User>): Promise<User>
  listUsers(): Promise<User[]>
  createDevice(d: Omit<Device, 'id'>): Promise<Device>
  getDeviceByTokenHash(hash: string): Promise<Device | undefined>
  getDeviceByPairingCode(code: string): Promise<Device | undefined>
  updateDevice(id: string, patch: Partial<Device>): Promise<Device>

  // people & memory
  createPerson(p: Omit<Person, 'id' | 'createdAt'>): Promise<Person>
  getPerson(id: string): Promise<Person | undefined>
  listPeople(ownerUserId: string): Promise<Person[]>
  updatePerson(id: string, patch: Partial<Person>): Promise<Person>
  /** People records (in anyone's vault) that are linked to this Recall user. */
  listPeopleLinkedTo(linkedUserId: string): Promise<Person[]>
  createMemory(m: Omit<Memory, 'id' | 'createdAt'>): Promise<Memory>
  getMemory(id: string): Promise<Memory | undefined>
  updateMemory(id: string, patch: Partial<Memory>): Promise<Memory>
  /** Hard delete. */
  deleteMemory(id: string): Promise<void>
  listMemories(ownerUserId: string, personId: string): Promise<Memory[]>
  createCommitment(c: Omit<Commitment, 'id' | 'createdAt'>): Promise<Commitment>
  getCommitment(id: string): Promise<Commitment | undefined>
  updateCommitment(id: string, patch: Partial<Commitment>): Promise<Commitment>
  deleteCommitmentsByMemory(memoryId: string): Promise<void>
  deleteCommitment(id: string): Promise<void>
  listCommitments(ownerUserId: string, filter?: { personId?: string; eventId?: string; status?: Commitment['status'] }): Promise<Commitment[]>

  // folders
  findFolderByDate(ownerUserId: string, date: string): Promise<Folder | undefined>
  createFolder(f: Omit<Folder, 'id' | 'createdAt'>): Promise<Folder>
  getFolder(id: string): Promise<Folder | undefined>
  updateFolder(id: string, patch: Partial<Folder>): Promise<Folder>
  listFolders(ownerUserId: string): Promise<(Folder & { peopleCount: number })[]>
  deleteFolder(id: string): Promise<void>
  addPersonToFolder(folderId: string, personId: string): Promise<void>
  listFolderPeople(folderId: string): Promise<Person[]>

  // receipts
  createReceipt(r: Omit<Receipt, 'id' | 'sentAt'>): Promise<Receipt>
  getReceipt(id: string): Promise<Receipt | undefined>
  listReceiptsByOwner(ownerUserId: string): Promise<Receipt[]>
  updateReceipt(id: string, patch: Partial<Receipt>): Promise<Receipt>

  // actions
  createAction(a: Omit<Action, 'id' | 'createdAt'>): Promise<Action>
  getAction(id: string): Promise<Action | undefined>
  updateAction(id: string, patch: Partial<Action>): Promise<Action>

  // same card
  createSameCard(s: Omit<SameCard, 'id' | 'createdAt'>): Promise<SameCard>
  getSameCard(id: string): Promise<SameCard | undefined>
  listSameCards(userId: string): Promise<SameCard[]>
  updateSameCard(id: string, patch: Partial<SameCard>): Promise<SameCard>

  // ledger (append-only)
  appendLedger(e: LedgerEntry): Promise<void>
  lastLedger(userId: string): Promise<LedgerEntry | undefined>
  listLedger(userId: string): Promise<LedgerEntry[]>
}
