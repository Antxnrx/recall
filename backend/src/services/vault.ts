import type { Commitment, Folder, Memory, Person, Store, User } from '../store/types.js'
import { signId } from './crypto.js'
import type { Ledger } from './ledger.js'

export const ROLE_BADGES = ['Builder', 'Trader', 'Creator', 'Investor', 'Protocol', 'Other'] as const
export type RoleBadge = (typeof ROLE_BADGES)[number]

export class VaultError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'invalid' | 'forbidden') {
    super(message)
  }
}

// Shapes the Mini App renders (snake_case, matches telegram-app/src/types.ts).
export interface PersonCard {
  id: string
  name: string
  telegram_username?: string
  role_badge: RoleBadge
  company?: string
  email?: string
  linked: boolean
  avatar_url?: string
  bio?: string
  topics: string[]
  latest_memory?: string
  latest_status?: Memory['consentStatus']
  open_you_owe: number
  open_they_owe: number
  connected_via: Person['connectedVia']
  created_at: string
}

export interface PersonDetail extends PersonCard {
  memories: { id: string; content: string; consent_status: Memory['consentStatus']; edited_by_name?: string; captured_at: string }[]
  /** Notes hard-deleted at the person's request (count only: nothing is kept). */
  removed_count: number
  commitments: { id: string; who: 'me' | 'them'; what: string; due_at?: string; status: Commitment['status'] }[]
}

export interface FolderView {
  id: string
  name: string
  date_start: string
  date_end: string
  people: PersonCard[]
  created_at: string
}

export interface RemembersMe {
  person_id: string
  owner_name: string
  owner_username?: string
  connected_at: string
  memories: { id: string; content: string; consent_status: Memory['consentStatus']; captured_at: string }[]
  they_owe_you: { what: string; due_at?: string }[]
  you_owe_them: { what: string; due_at?: string }[]
}

/** YYYY-MM-DD for `d` in `tz`. */
export function localDate(d: Date, tz: string) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  } catch {
    return d.toISOString().slice(0, 10)
  }
}

function folderName(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

const badgeOf = (p: Person): RoleBadge => ((ROLE_BADGES as readonly string[]).includes(p.roleBadge ?? '') ? (p.roleBadge as RoleBadge) : 'Other')

/**
 * The people side of Recall: folders by day, player cards, card detail,
 * search, and "who remembers me" (everything other Recall users keep about you).
 */
export class Vault {
  constructor(
    private store: Store,
    private ledger: Ledger,
    private now: () => Date = () => new Date(),
    private photos?: { secret: string; baseUrl: string },
  ) {}

  /** Stored photos are served from an unguessable, stable link (an <img> can't send Telegram auth). */
  photoLink(p: Person): string | undefined {
    if (!p.photoUrl) return undefined
    if (!p.photoUrl.startsWith('data:')) return p.photoUrl
    return this.photos ? `${this.photos.baseUrl}/p/${signId(p.id, this.photos.secret, 'photo')}` : undefined
  }

  /** File a person into the owner's folder for today (created on first use). */
  async fileToday(owner: User, personId: string): Promise<Folder> {
    const date = localDate(this.now(), owner.tz)
    const folder = (await this.store.findFolderByDate(owner.id, date)) ?? (await this.store.createFolder({ ownerUserId: owner.id, name: folderName(date), dateStart: date, dateEnd: date }))
    await this.store.addPersonToFolder(folder.id, personId)
    return folder
  }

  async card(owner: User, p: Person): Promise<PersonCard> {
    const [memories, open] = await Promise.all([this.store.listMemories(owner.id, p.id), this.store.listCommitments(owner.id, { personId: p.id, status: 'open' })])
    const topics = [...new Set([...(p.company ? [p.company] : []), ...memories.flatMap((m) => m.topics)])].slice(0, 4)
    return {
      id: p.id,
      name: p.displayName,
      telegram_username: p.telegramUsername,
      role_badge: badgeOf(p),
      company: p.company,
      email: p.email,
      linked: Boolean(p.linkedUserId),
      avatar_url: this.photoLink(p),
      bio: p.bio,
      topics,
      latest_memory: memories[0]?.content,
      latest_status: memories[0]?.consentStatus,
      open_you_owe: open.filter((c) => c.who === 'me').length,
      open_they_owe: open.filter((c) => c.who === 'them').length,
      connected_via: p.connectedVia,
      created_at: p.createdAt,
    }
  }

  async folders(owner: User): Promise<FolderView[]> {
    const folders = await this.store.listFolders(owner.id)
    return Promise.all(
      folders.map(async (f) => ({
        id: f.id,
        name: f.name,
        date_start: f.dateStart,
        date_end: f.dateEnd,
        created_at: f.createdAt,
        people: await Promise.all((await this.store.listFolderPeople(f.id)).map((p) => this.card(owner, p))),
      })),
    )
  }

  async renameFolder(owner: User, folderId: string, name: string) {
    const f = await this.ownFolder(owner, folderId)
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!clean) throw new VaultError('name required', 'invalid')
    return this.store.updateFolder(f.id, { name: clean })
  }

  /** Merge folders into the first one; its date range grows to cover all of them. */
  async mergeFolders(owner: User, ids: string[], name?: string) {
    const unique = [...new Set(ids)]
    if (unique.length < 2) throw new VaultError('pick at least two folders', 'invalid')
    const folders = await Promise.all(unique.map((id) => this.ownFolder(owner, id)))
    const [keep, ...rest] = folders
    for (const f of rest) {
      for (const p of await this.store.listFolderPeople(f.id)) await this.store.addPersonToFolder(keep.id, p.id)
      await this.store.deleteFolder(f.id)
    }
    const dateStart = folders.map((f) => f.dateStart).sort()[0]
    const dateEnd = folders.map((f) => f.dateEnd).sort().at(-1)!
    await this.store.updateFolder(keep.id, { dateStart, dateEnd, ...(name?.trim() ? { name: name.trim().slice(0, 60) } : {}) })
    return (await this.folders(owner)).find((f) => f.id === keep.id)!
  }

  async person(owner: User, personId: string): Promise<PersonDetail> {
    const p = await this.ownPerson(owner, personId)
    const [card, memories, commitments, receipts] = await Promise.all([
      this.card(owner, p),
      this.store.listMemories(owner.id, p.id),
      this.store.listCommitments(owner.id, { personId: p.id }),
      p.linkedUserId ? this.store.listReceiptsByOwner(owner.id) : Promise.resolve([]),
    ])
    return {
      ...card,
      memories: memories.map((m) => ({ id: m.id, content: m.content, consent_status: m.consentStatus, edited_by_name: m.editedByName, captured_at: m.createdAt })),
      removed_count: receipts.filter((r) => r.subjectUserId === p.linkedUserId && r.status === 'deleted').length,
      commitments: commitments
        .filter((c) => c.status !== 'dropped')
        .map((c) => ({ id: c.id, who: c.who, what: c.what, due_at: c.dueAt, status: c.status })),
    }
  }

  async setRole(owner: User, personId: string, role: string) {
    const p = await this.ownPerson(owner, personId)
    if (!(ROLE_BADGES as readonly string[]).includes(role)) throw new VaultError('unknown role', 'invalid')
    await this.store.updatePerson(p.id, { roleBadge: role })
    return this.person(owner, p.id)
  }

  async setCommitmentStatus(owner: User, commitmentId: string, status: Commitment['status']) {
    const c = await this.store.getCommitment(commitmentId)
    if (!c || c.ownerUserId !== owner.id) throw new VaultError('not found', 'not_found')
    if (!['open', 'done', 'dropped'].includes(status)) throw new VaultError('bad status', 'invalid')
    return this.store.updateCommitment(c.id, { status })
  }

  /** Instant search across names, companies, roles, handles, topics and notes. */
  async search(owner: User, q: string): Promise<PersonCard[]> {
    const people = await this.store.listPeople(owner.id)
    const needle = q.toLowerCase().trim()
    if (!needle) return Promise.all(people.map((p) => this.card(owner, p)))
    const out: PersonCard[] = []
    for (const p of people) {
      const memories = await this.store.listMemories(owner.id, p.id)
      const hay = [p.displayName, p.company, p.roleBadge, p.email, p.telegramUsername, ...memories.map((m) => m.content), ...memories.flatMap((m) => m.topics)].filter(Boolean).join(' ').toLowerCase()
      if (hay.includes(needle)) out.push(await this.card(owner, p))
    }
    return out
  }

  /** Everything other Recall users keep about `me`. Nothing about me is hidden from me. */
  async remembersMe(me: User): Promise<RemembersMe[]> {
    const records = await this.store.listPeopleLinkedTo(me.id)
    const out: RemembersMe[] = []
    for (const p of records) {
      const owner = await this.store.getUser(p.ownerUserId)
      if (!owner) continue
      const [memories, commitments] = await Promise.all([this.store.listMemories(owner.id, p.id), this.store.listCommitments(owner.id, { personId: p.id, status: 'open' })])
      out.push({
        person_id: p.id,
        owner_name: owner.displayName,
        owner_username: owner.telegramUsername,
        connected_at: p.createdAt,
        memories: memories.map((m) => ({ id: m.id, content: m.content, consent_status: m.consentStatus, captured_at: m.createdAt })),
        they_owe_you: commitments.filter((c) => c.who === 'me').map((c) => ({ what: c.what, due_at: c.dueAt })),
        you_owe_them: commitments.filter((c) => c.who === 'them').map((c) => ({ what: c.what, due_at: c.dueAt })),
      })
    }
    return out
  }

  /**
   * "Forget me": hard-deletes every note and promise `owner` keeps about `me`
   * and unlinks the card (it stays as a bare name, like a calendar guest).
   */
  async forgetMe(me: User, personId: string): Promise<{ ownerId: string; ownerTelegramId?: number; removed: number }> {
    const p = await this.store.getPerson(personId)
    if (!p || p.linkedUserId !== me.id) throw new VaultError('not found', 'not_found')
    const memories = await this.store.listMemories(p.ownerUserId, p.id)
    for (const m of memories) {
      await this.store.deleteCommitmentsByMemory(m.id)
      await this.store.deleteMemory(m.id)
    }
    for (const c of await this.store.listCommitments(p.ownerUserId, { personId: p.id })) await this.store.deleteCommitment(c.id)
    for (const r of await this.store.listReceiptsByOwner(p.ownerUserId)) {
      if (r.subjectUserId === me.id && r.status !== 'deleted') await this.store.updateReceipt(r.id, { status: 'deleted', memoryId: undefined, actedAt: this.now().toISOString() })
    }
    await this.store.updatePerson(p.id, { linkedUserId: undefined, company: undefined, roleBadge: 'Other' })
    await this.ledger.append(p.ownerUserId, 'subject.forgot', { personId: p.id, removed: memories.length })
    await this.ledger.append(me.id, 'forget.requested', { personId: p.id, removed: memories.length })
    const owner = await this.store.getUser(p.ownerUserId)
    return { ownerId: p.ownerUserId, ownerTelegramId: owner?.telegramId, removed: memories.length }
  }

  private async ownPerson(owner: User, personId: string) {
    const p = await this.store.getPerson(personId)
    if (!p || p.ownerUserId !== owner.id) throw new VaultError('not found', 'not_found')
    return p
  }
  private async ownFolder(owner: User, folderId: string) {
    const f = await this.store.getFolder(folderId)
    if (!f || f.ownerUserId !== owner.id) throw new VaultError('not found', 'not_found')
    return f
  }
}
