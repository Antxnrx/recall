import { randomUUID } from 'node:crypto'
import type { Action, Commitment, Device, LedgerEntry, Memory, Person, SameCard, Store, User } from './types.js'

const now = () => new Date().toISOString()

/** In-memory store for tests and DEMO_MODE. Same contract as the Supabase store. */
export class MemoryStore implements Store {
  users = new Map<string, User>()
  devices = new Map<string, Device>()
  people = new Map<string, Person>()
  memories = new Map<string, Memory>()
  commitments = new Map<string, Commitment>()
  actions = new Map<string, Action>()
  sameCards = new Map<string, SameCard>()
  ledger = new Map<string, LedgerEntry[]>()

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
  async updateUser(id: string, patch: Partial<User>) {
    const u = this.users.get(id)
    if (!u) throw new Error('user not found')
    const next = { ...u, ...patch, id }
    this.users.set(id, next)
    return next
  }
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
    const d = this.devices.get(id)
    if (!d) throw new Error('device not found')
    const next = { ...d, ...patch, id }
    this.devices.set(id, next)
    return next
  }
  async createPerson(p: Omit<Person, 'id' | 'createdAt'>) {
    const person = { ...p, id: randomUUID(), createdAt: now() }
    this.people.set(person.id, person)
    return person
  }
  async getPerson(id: string) {
    return this.people.get(id)
  }
  async listPeople(ownerUserId: string) {
    return [...this.people.values()].filter((p) => p.ownerUserId === ownerUserId)
  }
  async createMemory(m: Omit<Memory, 'id' | 'createdAt'>) {
    const memory = { ...m, id: randomUUID(), createdAt: now() }
    this.memories.set(memory.id, memory)
    return memory
  }
  async listMemories(ownerUserId: string, personId: string) {
    return [...this.memories.values()]
      .filter((m) => m.ownerUserId === ownerUserId && m.personId === personId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  async createCommitment(c: Omit<Commitment, 'id' | 'createdAt'>) {
    const commitment = { ...c, id: randomUUID(), createdAt: now() }
    this.commitments.set(commitment.id, commitment)
    return commitment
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
  async createAction(a: Omit<Action, 'id' | 'createdAt'>) {
    const action = { ...a, id: randomUUID(), createdAt: now() }
    this.actions.set(action.id, action)
    return action
  }
  async getAction(id: string) {
    return this.actions.get(id)
  }
  async updateAction(id: string, patch: Partial<Action>) {
    const a = this.actions.get(id)
    if (!a) throw new Error('action not found')
    const next = { ...a, ...patch, id }
    this.actions.set(id, next)
    return next
  }
  async createSameCard(s: Omit<SameCard, 'id' | 'createdAt'>) {
    const card = { ...s, id: randomUUID(), createdAt: now() }
    this.sameCards.set(card.id, card)
    return card
  }
  async getSameCard(id: string) {
    return this.sameCards.get(id)
  }
  async updateSameCard(id: string, patch: Partial<SameCard>) {
    const s = this.sameCards.get(id)
    if (!s) throw new Error('same card not found')
    const next = { ...s, ...patch, id }
    this.sameCards.set(id, next)
    return next
  }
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
