import { randomUUID } from 'node:crypto'
import type { Action, Commitment, Device, Folder, LedgerEntry, Memory, Person, Receipt, SameCard, Store, User } from './types.js'

const now = () => new Date().toISOString()

function patchIn<T extends { id: string }>(map: Map<string, T>, id: string, patch: Partial<T>, what: string): T {
  const cur = map.get(id)
  if (!cur) throw new Error(`${what} not found`)
  const next = { ...cur, ...patch, id }
  map.set(id, next)
  return next
}

/** In-memory store for tests and DEMO_MODE. Same contract as the Supabase store. */
export class MemoryStore implements Store {
  users = new Map<string, User>()
  devices = new Map<string, Device>()
  people = new Map<string, Person>()
  memories = new Map<string, Memory>()
  commitments = new Map<string, Commitment>()
  folders = new Map<string, Folder>()
  folderPeople = new Map<string, Set<string>>()
  receipts = new Map<string, Receipt>()
  actions = new Map<string, Action>()
  sameCards = new Map<string, SameCard>()
  ledger = new Map<string, LedgerEntry[]>()

  // ------------------------------------------------------------ users
  async createUser(u: Omit<User, 'id' | 'createdAt'>) {
    const user = { ...u, id: randomUUID(), createdAt: now() }
    this.users.set(user.id, user)
    return user
  }
  async getUser(id: string) {
    return this.users.get(id)
  }
  async getUserByTelegramId(telegramId: number) {
    return [...this.users.values()].find((u) => u.telegramId === telegramId)
  }
  async getUserByStatusToken(token: string) {
    return [...this.users.values()].find((u) => u.statusToken === token)
  }
  async getUserByConnectCode(code: string) {
    return [...this.users.values()].find((u) => u.connectCode === code)
  }
  async updateUser(id: string, patch: Partial<User>) {
    return patchIn(this.users, id, patch, 'user')
  }
  async listUsers() {
    return [...this.users.values()]
  }

  // ---------------------------------------------------------- devices
  async createDevice(d: Omit<Device, 'id'>) {
    const device = { ...d, id: randomUUID() }
    this.devices.set(device.id, device)
    return device
  }
  async getDeviceByTokenHash(hash: string) {
    return [...this.devices.values()].find((d) => d.tokenHash === hash)
  }
  async getDeviceByPairingCode(code: string) {
    return [...this.devices.values()].find((d) => d.pairingCode === code)
  }
  async updateDevice(id: string, patch: Partial<Device>) {
    return patchIn(this.devices, id, patch, 'device')
  }

  // ----------------------------------------------------------- people
  async createPerson(p: Omit<Person, 'id' | 'createdAt'>) {
    const person = { ...p, id: randomUUID(), createdAt: now() }
    this.people.set(person.id, person)
    return person
  }
  async getPerson(id: string) {
    return this.people.get(id)
  }
  async listPeople(ownerUserId: string) {
    return [...this.people.values()].filter((p) => p.ownerUserId === ownerUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  async updatePerson(id: string, patch: Partial<Person>) {
    return patchIn(this.people, id, patch, 'person')
  }
  async listPeopleLinkedTo(linkedUserId: string) {
    return [...this.people.values()].filter((p) => p.linkedUserId === linkedUserId)
  }

  // --------------------------------------------------------- memories
  async createMemory(m: Omit<Memory, 'id' | 'createdAt'>) {
    const memory = { ...m, id: randomUUID(), createdAt: now() }
    this.memories.set(memory.id, memory)
    return memory
  }
  async getMemory(id: string) {
    return this.memories.get(id)
  }
  async updateMemory(id: string, patch: Partial<Memory>) {
    return patchIn(this.memories, id, patch, 'memory')
  }
  async deleteMemory(id: string) {
    this.memories.delete(id)
    for (const r of this.receipts.values()) if (r.memoryId === id) this.receipts.set(r.id, { ...r, memoryId: undefined })
  }
  async listMemories(ownerUserId: string, personId: string) {
    return [...this.memories.values()]
      .filter((m) => m.ownerUserId === ownerUserId && m.personId === personId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  // ------------------------------------------------------ commitments
  async createCommitment(c: Omit<Commitment, 'id' | 'createdAt'>) {
    const commitment = { ...c, id: randomUUID(), createdAt: now() }
    this.commitments.set(commitment.id, commitment)
    return commitment
  }
  async getCommitment(id: string) {
    return this.commitments.get(id)
  }
  async updateCommitment(id: string, patch: Partial<Commitment>) {
    return patchIn(this.commitments, id, patch, 'commitment')
  }
  async deleteCommitmentsByMemory(memoryId: string) {
    for (const [id, c] of this.commitments) if (c.memoryId === memoryId) this.commitments.delete(id)
  }
  async deleteCommitment(id: string) {
    this.commitments.delete(id)
  }
  async listCommitments(ownerUserId: string, filter: { personId?: string; eventId?: string; status?: Commitment['status'] } = {}) {
    return [...this.commitments.values()].filter(
      (c) =>
        c.ownerUserId === ownerUserId &&
        (!filter.personId || c.personId === filter.personId) &&
        (!filter.eventId || c.eventId === filter.eventId) &&
        (!filter.status || c.status === filter.status),
    )
  }

  // ---------------------------------------------------------- folders
  async findFolderByDate(ownerUserId: string, date: string) {
    return [...this.folders.values()].find((f) => f.ownerUserId === ownerUserId && f.dateStart <= date && date <= f.dateEnd)
  }
  async createFolder(f: Omit<Folder, 'id' | 'createdAt'>) {
    const folder = { ...f, id: randomUUID(), createdAt: now() }
    this.folders.set(folder.id, folder)
    return folder
  }
  async getFolder(id: string) {
    return this.folders.get(id)
  }
  async updateFolder(id: string, patch: Partial<Folder>) {
    return patchIn(this.folders, id, patch, 'folder')
  }
  async listFolders(ownerUserId: string) {
    return [...this.folders.values()]
      .filter((f) => f.ownerUserId === ownerUserId)
      .sort((a, b) => b.dateEnd.localeCompare(a.dateEnd))
      .map((f) => ({ ...f, peopleCount: this.folderPeople.get(f.id)?.size ?? 0 }))
  }
  async deleteFolder(id: string) {
    this.folders.delete(id)
    this.folderPeople.delete(id)
  }
  async addPersonToFolder(folderId: string, personId: string) {
    const set = this.folderPeople.get(folderId) ?? new Set<string>()
    set.add(personId)
    this.folderPeople.set(folderId, set)
  }
  async listFolderPeople(folderId: string) {
    return [...(this.folderPeople.get(folderId) ?? [])].map((id) => this.people.get(id)).filter((p): p is Person => Boolean(p))
  }

  // --------------------------------------------------------- receipts
  async createReceipt(r: Omit<Receipt, 'id' | 'sentAt'>) {
    const receipt = { ...r, id: randomUUID(), sentAt: now() }
    this.receipts.set(receipt.id, receipt)
    return receipt
  }
  async getReceipt(id: string) {
    return this.receipts.get(id)
  }
  async updateReceipt(id: string, patch: Partial<Receipt>) {
    return patchIn(this.receipts, id, patch, 'receipt')
  }
  async listReceiptsByOwner(ownerUserId: string) {
    return [...this.receipts.values()].filter((r) => r.ownerUserId === ownerUserId)
  }

  // ---------------------------------------------------------- actions
  async createAction(a: Omit<Action, 'id' | 'createdAt'>) {
    const action = { ...a, id: randomUUID(), createdAt: now() }
    this.actions.set(action.id, action)
    return action
  }
  async getAction(id: string) {
    return this.actions.get(id)
  }
  async updateAction(id: string, patch: Partial<Action>) {
    return patchIn(this.actions, id, patch, 'action')
  }

  // -------------------------------------------------------- same card
  async createSameCard(s: Omit<SameCard, 'id' | 'createdAt'>) {
    const card = { ...s, id: randomUUID(), createdAt: now() }
    this.sameCards.set(card.id, card)
    return card
  }
  async getSameCard(id: string) {
    return this.sameCards.get(id)
  }
  async updateSameCard(id: string, patch: Partial<SameCard>) {
    return patchIn(this.sameCards, id, patch, 'same card')
  }
  async listSameCards(userId: string) {
    return [...this.sameCards.values()].filter((c) => c.userA === userId || c.userB === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  // ----------------------------------------------------------- ledger
  async appendLedger(e: LedgerEntry) {
    const list = this.ledger.get(e.userId) ?? []
    list.push(e)
    this.ledger.set(e.userId, list)
  }
  async lastLedger(userId: string) {
    const list = this.ledger.get(userId)
    return list?.[list.length - 1]
  }
  async listLedger(userId: string) {
    return [...(this.ledger.get(userId) ?? [])]
  }
}
