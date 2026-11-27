import { randomUUID } from 'node:crypto'
import type { CalendarProvider } from '../providers/calendar.js'
import type { Person, Store, User } from '../store/types.js'
import type { RecallBus, RecallEvents } from './events.js'
import type { Glass } from './glass.js'
import type { Interpreter, NoteExtraction } from './interpreter.js'
import type { Ledger } from './ledger.js'
import { fitBytes } from './text.js'
import { formatDay, parseWhen } from './timeparse.js'

export interface ProposedNote {
  id: string
  userId: string
  captureId?: string
  eventId?: string
  personId?: string
  personName?: string
  personEmail?: string
  company?: string
  roleBadge?: string
  content: string
  topics: string[]
  commitments: { who: 'me' | 'them'; what: string; quote: string; dueAt?: string }[]
  dropped: number
  expiresAt: number
}

export class NoteError extends Error {
  constructor(message: string, readonly code: 'declined' | 'not_found' | 'empty') {
    super(message)
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()

/**
 * Every commitment must be backed by the wearer's own words: its quote has to
 * appear verbatim (after normalization) in the transcript. Anything else is
 * dropped — the model proposes, this code decides.
 */
export function validateCommitments(transcript: string, commitments: NoteExtraction['commitments']) {
  const t = norm(transcript)
  const kept = commitments.filter((c) => c.quote.trim().length >= 4 && t.includes(norm(c.quote)) && c.what.trim().length > 0)
  return { kept, dropped: commitments.length - kept.length }
}

export type NoteSavedHook = (e: RecallEvents['note.saved']) => Promise<unknown>

export class Notes {
  private proposed = new Map<string, ProposedNote>()
  /** Awaited after a save (receipts). Hooks must not throw. */
  readonly afterSave: NoteSavedHook[] = []
  /** Called when a note creates a new person (filing into today's folder). */
  onNewPerson?: (user: User, person: Person) => Promise<unknown>

  constructor(
    private store: Store,
    private calendar: CalendarProvider,
    private interpreter: Interpreter,
    private glass: Glass,
    private ledger: Ledger,
    private bus: RecallBus,
    private now: () => Date = () => new Date(),
  ) {}

  /** Turn a dictated transcript into a proposed note. Nothing is stored until confirm(). Transcript is not kept. */
  async propose(user: User, transcript: string, opts: { captureId?: string; eventId?: string; personId?: string }): Promise<ProposedNote> {
    if (this.glass.isDeclined(user.id, opts.captureId)) throw new NoteError('someone nearby asked not to be noted', 'declined')
    if (!transcript.trim()) throw new NoteError('nothing was heard', 'empty')

    let attendees: { name: string; email: string }[] = []
    let meetingTitle: string | undefined
    if (opts.eventId) {
      try {
        const ev = await this.calendar.getEvent(user.id, opts.eventId)
        meetingTitle = ev.title
        attendees = ev.attendees.filter((a) => !a.self).map((a) => ({ name: a.name || a.email.split('@')[0], email: a.email }))
      } catch {
        /* note still works without meeting context */
      }
    }
    const people = await this.store.listPeople(user.id)
    const ext = await this.interpreter.note(transcript, { attendees: [...attendees.map((a) => a.name), ...people.map((p) => p.displayName)], meetingTitle })
    const { kept, dropped } = validateCommitments(transcript, ext.commitments)

    let person: Person | undefined = opts.personId ? await this.store.getPerson(opts.personId) : undefined
    if (person && person.ownerUserId !== user.id) person = undefined
    const nameHint = ext.person?.toLowerCase().split(/\s+/)[0]
    if (!person && nameHint) person = people.find((p) => p.displayName.toLowerCase().split(/\s+/)[0] === nameHint)
    let fallbackAttendee = nameHint ? attendees.find((a) => a.name.toLowerCase().split(/\s+/)[0] === nameHint) : undefined
    // One other person in the meeting and no name said: that's who the note is about.
    if (!person && !fallbackAttendee && attendees.length === 1) fallbackAttendee = attendees[0]
    if (!person && fallbackAttendee) person = people.find((p) => p.email?.toLowerCase() === fallbackAttendee!.email.toLowerCase())

    const content = [ext.company && `${ext.company}`, ...ext.topics].filter(Boolean).join(' · ') || fitBytes(transcript, 120)
    const note: ProposedNote = {
      id: randomUUID(),
      userId: user.id,
      captureId: opts.captureId,
      eventId: opts.eventId,
      personId: person?.id,
      personName: person?.displayName ?? fallbackAttendee?.name ?? ext.person ?? undefined,
      personEmail: person?.email ?? fallbackAttendee?.email,
      company: ext.company ?? undefined,
      roleBadge: ext.role_badge ?? undefined,
      content: fitBytes(content, 200),
      topics: ext.topics.map((t) => fitBytes(t, 40)).slice(0, 5),
      commitments: kept.map((c) => ({ who: c.who, what: c.what, quote: c.quote, dueAt: c.due_text ? parseWhen(c.due_text, this.now(), user.tz)?.toISOString() : undefined })),
      dropped,
      expiresAt: this.now().getTime() + 10 * 60_000,
    }
    this.proposed.set(note.id, note)
    this.gc()
    return note
  }

  lensLines(note: ProposedNote, tz: string): string[] {
    const lines = [fitBytes(`SAVE ABOUT ${(note.personName ?? 'THEM').toUpperCase()}?`), fitBytes(note.content)]
    for (const c of note.commitments.slice(0, 3)) {
      lines.push(fitBytes(`${c.who === 'me' ? 'You owe' : 'They owe'}: ${c.what}${c.dueAt ? ` (${formatDay(c.dueAt, tz)})` : ''}`))
    }
    return lines
  }

  async confirm(user: User, noteId: string) {
    const note = this.proposed.get(noteId)
    if (!note || note.userId !== user.id || note.expiresAt < this.now().getTime()) throw new NoteError('note not found or expired', 'not_found')
    if (this.glass.isDeclined(user.id, note.captureId)) {
      this.proposed.delete(noteId)
      await this.ledger.append(user.id, 'note.discarded', { reason: 'declined', captureId: note.captureId })
      throw new NoteError('someone nearby asked not to be noted', 'declined')
    }
    this.proposed.delete(noteId)
    let person = note.personId ? await this.store.getPerson(note.personId) : undefined
    // Learn the calendar email of a QR-connected person the first time they're noted in a meeting.
    if (person && !person.email && note.personEmail) person = await this.store.updatePerson(person.id, { email: note.personEmail })
    if (!person) {
      person = await this.store.createPerson({
        ownerUserId: user.id,
        displayName: note.personName ?? 'Unknown',
        email: note.personEmail,
        company: note.company,
        roleBadge: note.roleBadge,
        connectedVia: note.eventId ? 'calendar' : 'voice',
      })
      await this.onNewPerson?.(user, person)
    }
    // Profile notes about someone who can't see them stay private to the wearer;
    // for linked (consenting) people they go out as a receipt and start "pending".
    const memory = await this.store.createMemory({ ownerUserId: user.id, personId: person.id, eventId: note.eventId, content: note.content, topics: note.topics, consentStatus: person.linkedUserId ? 'pending' : 'private' })
    for (const c of note.commitments) {
      await this.store.createCommitment({ ownerUserId: user.id, personId: person.id, memoryId: memory.id, eventId: note.eventId, who: c.who, what: c.what, quote: c.quote, dueAt: c.dueAt, status: 'open' })
    }
    await this.ledger.append(user.id, 'note.saved', { memoryId: memory.id, personId: person.id, captureId: note.captureId, commitments: note.commitments.length })
    const saved: RecallEvents['note.saved'] = { userId: user.id, personId: person.id, memoryId: memory.id, content: memory.content, commitments: note.commitments.map(({ who, what, dueAt }) => ({ who, what, dueAt })) }
    for (const hook of this.afterSave) await hook(saved).catch((err) => console.warn('[notes] afterSave hook failed', (err as Error).message))
    this.bus.emit('note.saved', saved)
    return { person, memory, commitments: note.commitments.length }
  }

  async discard(user: User, noteId: string) {
    const note = this.proposed.get(noteId)
    if (!note || note.userId !== user.id) throw new NoteError('note not found', 'not_found')
    this.proposed.delete(noteId)
    await this.ledger.append(user.id, 'note.discarded', { reason: 'wearer', captureId: note.captureId })
  }

  private gc() {
    const t = this.now().getTime()
    for (const [id, n] of this.proposed) if (n.expiresAt < t) this.proposed.delete(id)
  }
}
