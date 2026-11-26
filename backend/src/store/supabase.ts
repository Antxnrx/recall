import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Action, Commitment, Device, LedgerEntry, Memory, Person, SameCard, Store, User } from './types.js'

type Row = Record<string, unknown>
const opt = <T>(v: unknown) => (v === null || v === undefined ? undefined : (v as T))

const toUser = (r: Row): User => ({
  id: r.id as string,
  telegramId: opt<number>(r.telegram_id === null ? null : Number(r.telegram_id)),
  telegramUsername: opt(r.telegram_username),
  displayName: r.display_name as string,
  googleEmail: opt(r.google_email),
  googleTokensEnc: opt(r.google_tokens_enc),
  tz: r.tz as string,
  statusToken: r.status_token as string,
  createdAt: r.created_at as string,
})
const fromUser = (u: Partial<User>): Row => ({
  telegram_id: u.telegramId,
  telegram_username: u.telegramUsername,
  display_name: u.displayName,
  google_email: u.googleEmail,
  google_tokens_enc: u.googleTokensEnc,
  tz: u.tz,
  status_token: u.statusToken,
})
const toDevice = (r: Row): Device => ({
  id: r.id as string,
  userId: opt(r.user_id),
  tokenHash: r.device_token_hash as string,
  pairingCode: opt(r.pairing_code),
  pairingExpiresAt: opt(r.pairing_expires_at),
  pairedAt: opt(r.paired_at),
})
const fromDevice = (d: Partial<Device>): Row => ({
  user_id: d.userId,
  device_token_hash: d.tokenHash,
  pairing_code: 'pairingCode' in d ? (d.pairingCode ?? null) : undefined,
  pairing_expires_at: 'pairingExpiresAt' in d ? (d.pairingExpiresAt ?? null) : undefined,
  paired_at: d.pairedAt,
})
const toPerson = (r: Row): Person => ({
  id: r.id as string,
  ownerUserId: r.user_id as string,
  displayName: r.name as string,
  email: opt(r.email),
  company: opt(r.company),
  roleBadge: opt(r.role_badge),
  telegramUsername: opt(r.telegram_username),
  linkedUserId: opt(r.linked_user_id),
  connectedVia: (r.connected_via as Person['connectedVia']) ?? 'calendar',
  createdAt: r.created_at as string,
})
const toMemory = (r: Row): Memory => ({
  id: r.id as string,
  ownerUserId: r.owner_user_id as string,
  personId: r.person_id as string,
  eventId: opt(r.event_id),
  content: r.content as string,
  topics: [],
  consentStatus: (r.consent_status as Memory['consentStatus']) ?? 'private',
  createdAt: r.captured_at as string,
})
const toCommitment = (r: Row): Commitment => ({
  id: r.id as string,
  ownerUserId: r.owner_user_id as string,
  personId: opt(r.person_id),
  eventId: opt(r.event_id),
  who: r.who as Commitment['who'],
  what: r.what as string,
  quote: r.quote as string,
  dueAt: opt(r.due_at),
  status: r.status as Commitment['status'],
  createdAt: r.created_at as string,
})
const toAction = (r: Row): Action => ({
  id: r.id as string,
  userId: r.user_id as string,
  type: r.type as Action['type'],
  eventId: r.event_id as string,
  payload: r.payload as Record<string, unknown>,
  reversePayload: opt(r.reverse_payload),
  status: r.status as Action['status'],
  createdAt: r.created_at as string,
  executedAt: opt(r.executed_at),
  undoneAt: opt(r.undone_at),
  undoDeadline: opt(r.undo_deadline),
})
const fromAction = (a: Partial<Action>): Row => ({
  user_id: a.userId,
  type: a.type,
  event_id: a.eventId,
  payload: a.payload,
  reverse_payload: a.reversePayload,
  status: a.status,
  executed_at: a.executedAt,
  undone_at: a.undoneAt,
  undo_deadline: a.undoDeadline,
})
const toCard = (r: Row): SameCard => ({
  id: r.id as string,
  meetingEventId: opt(r.meeting_event_id),
  userA: r.user_a as string,
  personId: r.person_id as string,
  userB: opt(r.user_b),
  items: r.items as SameCard['items'],
  lockedAAt: opt(r.locked_a_at),
  lockedBAt: opt(r.locked_b_at),
  status: r.status as SameCard['status'],
  followUps: opt(r.follow_ups),
  createdAt: r.created_at as string,
})
const fromCard = (s: Partial<SameCard>): Row => ({
  meeting_event_id: s.meetingEventId,
  user_a: s.userA,
  person_id: s.personId,
  user_b: s.userB,
  items: s.items,
  locked_a_at: s.lockedAAt,
  locked_b_at: s.lockedBAt,
  status: s.status,
  follow_ups: s.followUps,
})
const toLedger = (r: Row): LedgerEntry => ({
  userId: r.user_id as string,
  seq: r.seq as number,
  ts: new Date(r.ts as string).toISOString(),
  type: r.type as string,
  data: r.data as Record<string, unknown>,
  prevHash: r.prev_hash as string,
  hash: r.hash as string,
})

/** Drop undefined keys so PATCH-style updates don't null out columns. */
const clean = (r: Row) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined))

/** Production store on Supabase (service role). Schema: supabase/migrations/002_recall_v2.sql. */
export class SupabaseStore implements Store {
  private db: SupabaseClient
  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  }

  private async one(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row> {
    const { data, error } = await q
    if (error) throw new Error(`supabase: ${error.message}`)
    return data as Row
  }
  private async maybe(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row | undefined> {
    const { data, error } = await q
    if (error) throw new Error(`supabase: ${error.message}`)
    return (data as Row | null) ?? undefined
  }
  private async many(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row[]> {
    const { data, error } = await q
    if (error) throw new Error(`supabase: ${error.message}`)
    return (data as Row[] | null) ?? []
  }

  async createUser(u: Omit<User, 'id' | 'createdAt'>) {
    return toUser(await this.one(this.db.from('users').insert(clean(fromUser(u))).select().single()))
  }
  async getUser(id: string) {
    const r = await this.maybe(this.db.from('users').select().eq('id', id).maybeSingle())
    return r && toUser(r)
  }
  async getUserByTelegramId(telegramId: number) {
    const r = await this.maybe(this.db.from('users').select().eq('telegram_id', telegramId).maybeSingle())
    return r && toUser(r)
  }
  async getUserByStatusToken(token: string) {
    const r = await this.maybe(this.db.from('users').select().eq('status_token', token).maybeSingle())
    return r && toUser(r)
  }
  async updateUser(id: string, patch: Partial<User>) {
    return toUser(await this.one(this.db.from('users').update(clean(fromUser(patch))).eq('id', id).select().single()))
  }

  async createDevice(d: Omit<Device, 'id'>) {
    return toDevice(await this.one(this.db.from('devices').insert(clean(fromDevice(d))).select().single()))
  }
  async getDeviceByTokenHash(hash: string) {
    const r = await this.maybe(this.db.from('devices').select().eq('device_token_hash', hash).maybeSingle())
    return r && toDevice(r)
  }
  async getDeviceByPairingCode(code: string) {
    const r = await this.maybe(this.db.from('devices').select().eq('pairing_code', code).maybeSingle())
    return r && toDevice(r)
  }
  async updateDevice(id: string, patch: Partial<Device>) {
    return toDevice(await this.one(this.db.from('devices').update(clean(fromDevice(patch))).eq('id', id).select().single()))
  }

  async createPerson(p: Omit<Person, 'id' | 'createdAt'>) {
    const row = clean({ user_id: p.ownerUserId, name: p.displayName, email: p.email, company: p.company, role_badge: p.roleBadge ?? 'Other', telegram_username: p.telegramUsername, linked_user_id: p.linkedUserId, connected_via: p.connectedVia })
    return toPerson(await this.one(this.db.from('people').insert(row).select().single()))
  }
  async getPerson(id: string) {
    const r = await this.maybe(this.db.from('people').select().eq('id', id).maybeSingle())
    return r && toPerson(r)
  }
  async listPeople(ownerUserId: string) {
    return (await this.many(this.db.from('people').select().eq('user_id', ownerUserId))).map(toPerson)
  }

  async createMemory(m: Omit<Memory, 'id' | 'createdAt'>) {
    const row = clean({ owner_user_id: m.ownerUserId, person_id: m.personId, event_id: m.eventId, content: m.content, source: 'voice', consent_status: m.consentStatus })
    return toMemory(await this.one(this.db.from('memories').insert(row).select().single()))
  }
  async listMemories(ownerUserId: string, personId: string) {
    return (await this.many(this.db.from('memories').select().eq('owner_user_id', ownerUserId).eq('person_id', personId).order('captured_at', { ascending: false }))).map(toMemory)
  }

  async createCommitment(c: Omit<Commitment, 'id' | 'createdAt'>) {
    const row = clean({ owner_user_id: c.ownerUserId, person_id: c.personId, event_id: c.eventId, who: c.who, what: c.what, quote: c.quote, due_at: c.dueAt, status: c.status })
    return toCommitment(await this.one(this.db.from('commitments').insert(row).select().single()))
  }
  async listCommitments(ownerUserId: string, filter: { personId?: string; eventId?: string; status?: Commitment['status'] } = {}) {
    let q = this.db.from('commitments').select().eq('owner_user_id', ownerUserId)
    if (filter.personId) q = q.eq('person_id', filter.personId)
    if (filter.eventId) q = q.eq('event_id', filter.eventId)
    if (filter.status) q = q.eq('status', filter.status)
    return (await this.many(q.order('created_at'))).map(toCommitment)
  }

  async createAction(a: Omit<Action, 'id' | 'createdAt'>) {
    return toAction(await this.one(this.db.from('actions').insert(clean(fromAction(a))).select().single()))
  }
  async getAction(id: string) {
    const r = await this.maybe(this.db.from('actions').select().eq('id', id).maybeSingle())
    return r && toAction(r)
  }
  async updateAction(id: string, patch: Partial<Action>) {
    return toAction(await this.one(this.db.from('actions').update(clean(fromAction(patch))).eq('id', id).select().single()))
  }

  async createSameCard(s: Omit<SameCard, 'id' | 'createdAt'>) {
    return toCard(await this.one(this.db.from('same_cards').insert(clean(fromCard(s))).select().single()))
  }
  async getSameCard(id: string) {
    const r = await this.maybe(this.db.from('same_cards').select().eq('id', id).maybeSingle())
    return r && toCard(r)
  }
  async updateSameCard(id: string, patch: Partial<SameCard>) {
    return toCard(await this.one(this.db.from('same_cards').update(clean(fromCard(patch))).eq('id', id).select().single()))
  }

  async appendLedger(e: LedgerEntry) {
    const { error } = await this.db.from('consent_ledger').insert({ user_id: e.userId, seq: e.seq, ts: e.ts, type: e.type, data: e.data, prev_hash: e.prevHash, hash: e.hash })
    if (error) throw new Error(`supabase: ${error.message}`)
  }
  async lastLedger(userId: string) {
    const r = await this.maybe(this.db.from('consent_ledger').select().eq('user_id', userId).order('seq', { ascending: false }).limit(1).maybeSingle())
    return r && toLedger(r)
  }
  async listLedger(userId: string) {
    return (await this.many(this.db.from('consent_ledger').select().eq('user_id', userId).order('seq'))).map(toLedger)
  }
}
