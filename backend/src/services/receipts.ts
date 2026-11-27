import type { Receipt, Store, User } from '../store/types.js'
import type { RecallEvents } from './events.js'
import type { Ledger } from './ledger.js'
import type { Messenger, OutMessage } from './messenger.js'
import { firstName } from './text.js'
import { formatDay } from './timeparse.js'

export class ReceiptError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'forbidden' | 'invalid' | 'gone') {
    super(message)
  }
}

export const MAX_NOTE_CHARS = 500

/**
 * Ask-to-Remember receipts. When someone saves a note about a connected
 * person, that person gets it in Telegram and can approve, correct or delete
 * it. Delete is a hard delete: the note and its promises are gone, and the
 * owner only sees that one was removed at the person's request.
 */
export class Receipts {
  constructor(
    private store: Store,
    private ledger: Ledger,
    private messenger: Messenger,
    private opts: { miniAppUrl: string; now: () => Date },
  ) {}

  async onNoteSaved(e: RecallEvents['note.saved']): Promise<Receipt | undefined> {
    const person = await this.store.getPerson(e.personId)
    if (!person?.linkedUserId) return undefined
    const [owner, subject] = await Promise.all([this.store.getUser(e.userId), this.store.getUser(person.linkedUserId)])
    if (!owner || !subject?.telegramId) return undefined
    const receipt = await this.store.createReceipt({ memoryId: e.memoryId, ownerUserId: owner.id, subjectUserId: subject.id, status: 'sent' })
    await this.ledger.append(owner.id, 'receipt.sent', { receiptId: receipt.id, memoryId: e.memoryId })
    await this.messenger.send(subject.telegramId, this.message(receipt.id, owner, subject, e.content, e.commitments))
    return receipt
  }

  message(receiptId: string, owner: User, subject: User, content: string, commitments: { who: 'me' | 'them'; what: string; dueAt?: string }[]): OutMessage {
    const o = firstName(owner.displayName)
    const lines = [`📝 ${o} saved a note about you:`, `“${content}”`]
    for (const c of commitments) {
      const due = c.dueAt ? ` (${formatDay(c.dueAt, subject.tz)})` : ''
      lines.push(c.who === 'me' ? `• ${o} owes you: ${c.what}${due}` : `• You owe ${o}: ${c.what}${due}`)
    }
    lines.push('', 'It’s about you, so it’s your call: approve it, correct it, or delete it for good.')
    return {
      text: lines.join('\n'),
      buttons: [
        [{ text: '✓ Approve', callback: `rc:ok:${receiptId}` }, { text: '✎ Edit', webApp: `${this.opts.miniAppUrl}#/receipt/${receiptId}` }],
        [{ text: '🗑 Delete', callback: `rc:del:${receiptId}` }],
      ],
    }
  }

  async view(subject: User, receiptId: string) {
    const { receipt, owner } = await this.load(subject, receiptId)
    const memory = receipt.memoryId ? await this.store.getMemory(receipt.memoryId) : undefined
    const commitments = memory ? (await this.store.listCommitments(owner.id, { personId: memory.personId })).filter((c) => c.memoryId === memory.id) : []
    return {
      id: receipt.id,
      owner_name: owner.displayName,
      status: receipt.status,
      content: memory?.content ?? null,
      sent_at: receipt.sentAt,
      they_owe_you: commitments.filter((c) => c.who === 'me').map((c) => ({ what: c.what, due_at: c.dueAt })),
      you_owe_them: commitments.filter((c) => c.who === 'them').map((c) => ({ what: c.what, due_at: c.dueAt })),
    }
  }

  async approve(subject: User, receiptId: string) {
    const { receipt, owner, memoryId } = await this.loadLive(subject, receiptId)
    await this.store.updateMemory(memoryId, { consentStatus: 'approved' })
    const r = await this.store.updateReceipt(receipt.id, { status: 'approved', actedAt: this.opts.now().toISOString() })
    await this.ledger.append(owner.id, 'receipt.approved', { receiptId: receipt.id, memoryId })
    await this.notifyOwner(owner, `✓ ${firstName(subject.displayName)} approved your note.`)
    return r
  }

  async edit(subject: User, receiptId: string, content: string) {
    const text = content.replace(/\s+/g, ' ').trim()
    if (!text) throw new ReceiptError('the note cannot be empty (use Delete instead)', 'invalid')
    if (text.length > MAX_NOTE_CHARS) throw new ReceiptError(`keep it under ${MAX_NOTE_CHARS} characters`, 'invalid')
    const { receipt, owner, memoryId } = await this.loadLive(subject, receiptId)
    await this.store.updateMemory(memoryId, { content: text, consentStatus: 'edited', editedByName: firstName(subject.displayName) })
    const r = await this.store.updateReceipt(receipt.id, { status: 'edited', actedAt: this.opts.now().toISOString() })
    await this.ledger.append(owner.id, 'receipt.edited', { receiptId: receipt.id, memoryId })
    await this.notifyOwner(owner, `✎ ${firstName(subject.displayName)} corrected your note: “${text}”`)
    return r
  }

  /** Hard delete. Nothing of the note is kept anywhere. */
  async remove(subject: User, receiptId: string) {
    const { receipt, owner, memoryId } = await this.loadLive(subject, receiptId)
    await this.store.deleteCommitmentsByMemory(memoryId)
    await this.store.deleteMemory(memoryId)
    const r = await this.store.updateReceipt(receipt.id, { status: 'deleted', memoryId: undefined, actedAt: this.opts.now().toISOString() })
    await this.ledger.append(owner.id, 'receipt.deleted', { receiptId: receipt.id })
    await this.notifyOwner(owner, `🗑 A note about ${firstName(subject.displayName)} was removed at their request.`)
    return r
  }

  private async load(subject: User, receiptId: string) {
    const receipt = await this.store.getReceipt(receiptId)
    if (!receipt) throw new ReceiptError('receipt not found', 'not_found')
    if (receipt.subjectUserId !== subject.id) throw new ReceiptError('this receipt is not yours', 'forbidden')
    const owner = await this.store.getUser(receipt.ownerUserId)
    if (!owner) throw new ReceiptError('receipt not found', 'not_found')
    return { receipt, owner }
  }
  private async loadLive(subject: User, receiptId: string) {
    const { receipt, owner } = await this.load(subject, receiptId)
    if (receipt.status === 'deleted' || !receipt.memoryId) throw new ReceiptError('this note was already deleted', 'gone')
    return { receipt, owner, memoryId: receipt.memoryId }
  }
  private async notifyOwner(owner: User, text: string) {
    if (owner.telegramId) await this.messenger.send(owner.telegramId, { text })
  }
}
