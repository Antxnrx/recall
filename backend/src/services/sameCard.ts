import type { SameCard, SameCardItem, Store, User } from '../store/types.js'
import { signToken, verifyToken } from './crypto.js'
import { firstName, fitBytes } from './text.js'
import { formatDay } from './timeparse.js'
import type { RecallBus } from './events.js'
import type { Interpreter } from './interpreter.js'
import type { Ledger } from './ledger.js'

export class SameCardError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'forbidden' | 'empty' | 'invalid') {
    super(message)
  }
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').replace(/\s+/g, ' ').trim()

/**
 * Same Card: one shared "agreed next steps" card both people lock.
 * Side "a" is the wearer who created it; side "b" is the other person — a linked
 * Recall user (via the Telegram bot / Mini App) or anyone holding the signed link.
 */
export class SameCards {
  constructor(private store: Store, private interpreter: Interpreter, private ledger: Ledger, private bus: RecallBus, private linkSecret: string, private publicBaseUrl: string, private now: () => Date = () => new Date()) {}

  async create(userA: User, personId: string, meetingEventId?: string): Promise<SameCard> {
    const person = await this.store.getPerson(personId)
    if (!person || person.ownerUserId !== userA.id) throw new SameCardError('person not found', 'not_found')
    const items: SameCardItem[] = []
    const seen = new Set<string>()
    const add = (owner: 'a' | 'b', what: string, dueAt?: string) => {
      const k = `${owner}:${key(what)}`
      if (seen.has(k)) return
      seen.add(k)
      items.push({ owner, what, dueAt })
    }
    for (const c of await this.store.listCommitments(userA.id, { personId, status: 'open' })) add(c.who === 'me' ? 'a' : 'b', c.what, c.dueAt)
    // If the other side is a Recall user who also noted this meeting, merge their side.
    if (person.linkedUserId) {
      const theirPeople = await this.store.listPeople(person.linkedUserId)
      const meInTheirVault = theirPeople.find((p) => p.linkedUserId === userA.id)
      if (meInTheirVault) {
        for (const c of await this.store.listCommitments(person.linkedUserId, { personId: meInTheirVault.id, status: 'open' })) add(c.who === 'me' ? 'b' : 'a', c.what, c.dueAt)
      }
    }
    if (!items.length) throw new SameCardError('no commitments to share yet', 'empty')
    // One open card per person: reopening shows the same card (refreshed until anyone has locked it).
    const open = (await this.store.listSameCards(userA.id)).find((c) => c.userA === userA.id && c.personId === personId && c.status === 'proposed')
    if (open) {
      if (open.lockedAAt || open.lockedBAt || JSON.stringify(open.items) === JSON.stringify(items)) return open
      return this.store.updateSameCard(open.id, { items })
    }
    const card = await this.store.createSameCard({ meetingEventId, userA: userA.id, personId, userB: person.linkedUserId, items, status: 'proposed' })
    await this.ledger.append(userA.id, 'samecard.proposed', { cardId: card.id, items: items.length })
    this.bus.emit('samecard.proposed', { cardId: card.id, userA: userA.id, userB: card.userB, personId })
    return card
  }

  /** Signed link for the other side (no Telegram account needed — the one-person judge path). */
  counterpartLink(card: SameCard): string {
    const token = signToken({ purpose: 'samecard', cardId: card.id, side: 'b' }, this.linkSecret, 7 * 24 * 3600)
    return `${this.publicBaseUrl}/l/${token}`
  }

  resolveLink(token: string): { cardId: string; side: 'b' } | null {
    const p = verifyToken<{ purpose: string; cardId: string; side: 'b' }>(token, this.linkSecret)
    return p && p.purpose === 'samecard' ? { cardId: p.cardId, side: p.side } : null
  }

  async get(cardId: string) {
    const card = await this.store.getSameCard(cardId)
    if (!card) throw new SameCardError('card not found', 'not_found')
    return card
  }

  /** Side "a" locks via the wearer's device; side "b" via the bot/Mini App (linked user) or the signed link. */
  async lock(cardId: string, side: 'a' | 'b', actor?: { userId?: string }): Promise<SameCard> {
    const card = await this.get(cardId)
    if (side === 'a' && actor?.userId !== card.userA) throw new SameCardError('not your card', 'forbidden')
    if (side === 'b' && actor?.userId && card.userB && actor.userId !== card.userB) throw new SameCardError('not your card', 'forbidden')
    const ts = this.now().toISOString()
    let next = await this.store.updateSameCard(cardId, side === 'a' ? { lockedAAt: card.lockedAAt ?? ts } : { lockedBAt: card.lockedBAt ?? ts })
    await this.ledger.append(card.userA, 'samecard.locked', { cardId, side })
    if (next.lockedAAt && next.lockedBAt && next.status !== 'locked') {
      next = await this.finalize(next)
    }
    return next
  }

  private async finalize(card: SameCard): Promise<SameCard> {
    const userA = await this.store.getUser(card.userA)
    const person = await this.store.getPerson(card.personId)
    const nameA = userA?.displayName ?? 'Me'
    const nameB = person?.displayName ?? 'there'
    const a = card.items.filter((i) => i.owner === 'a').map((i) => i.what)
    const b = card.items.filter((i) => i.owner === 'b').map((i) => i.what)
    const followUps = {
      a: await this.interpreter.followUp({ fromName: nameA, toName: nameB, mine: a, theirs: b }),
      b: await this.interpreter.followUp({ fromName: nameB, toName: nameA, mine: b, theirs: a }),
    }
    const locked = await this.store.updateSameCard(card.id, { status: 'locked', followUps })
    await this.adoptPromises(locked)
    this.bus.emit('samecard.locked', { cardId: card.id, userA: card.userA, userB: card.userB, personId: card.personId, followUps })
    return locked
  }

  /**
   * A locked card is an agreement: each side's items become promises in that
   * side's own vault (if not already there), so due-date reminders reach
   * whoever owes each item — including the other person, when they're on Recall.
   */
  private async adoptPromises(card: SameCard) {
    const sides: { userId: string; personId: string; mine: 'a' | 'b' }[] = [{ userId: card.userA, personId: card.personId, mine: 'a' }]
    if (card.userB) {
      const aInB = (await this.store.listPeople(card.userB)).find((p) => p.linkedUserId === card.userA)
      if (aInB) sides.push({ userId: card.userB, personId: aInB.id, mine: 'b' })
    }
    for (const side of sides) {
      const existing = new Set((await this.store.listCommitments(side.userId, { personId: side.personId })).map((c) => `${c.who}:${key(c.what)}`))
      for (const item of card.items) {
        const who = item.owner === side.mine ? 'me' : 'them'
        if (existing.has(`${who}:${key(item.what)}`)) continue
        await this.store.createCommitment({ ownerUserId: side.userId, personId: side.personId, who, what: item.what, quote: 'Agreed on a locked Same Card', dueAt: item.dueAt, status: 'open' })
      }
    }
  }

  /** What the wearer's lens shows (G2 text budgets; glyphs the G2 font can draw). */
  async lensView(card: SameCard, tz: string) {
    const person = await this.store.getPerson(card.personId)
    const other = firstName(person?.displayName ?? 'them')
    const fmt = (i: SameCardItem) => (i.dueAt ? `${i.what} (${formatDay(i.dueAt, tz)})` : i.what)
    const lines = [
      ...card.items.filter((i) => i.owner === 'a').slice(0, 3).map((i) => fitBytes(`You: ${fmt(i)}`)),
      ...card.items.filter((i) => i.owner === 'b').slice(0, 3).map((i) => fitBytes(`${other}: ${fmt(i)}`)),
    ]
    const status = card.status === 'locked' ? 'locked' : card.lockedAAt ? 'waiting' : 'open'
    const footer = status === 'locked' ? 'Locked by both · follow-up in Telegram' : status === 'waiting' ? `Locked · waiting for ${other}` : 'tap: lock · 2× tap: back'
    return { cardId: card.id, title: fitBytes(`SAME CARD · ${(person?.displayName ?? 'THEM').toUpperCase()}`), lines, status, footer: fitBytes(footer), linked: Boolean(card.userB) }
  }
}
