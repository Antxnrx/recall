import type { CalendarProvider, CalEvent } from '../providers/calendar.js'
import { EtagMismatchError } from '../providers/calendar.js'
import type { Mailer } from '../providers/mail.js'
import type { Action, Commitment, Person, Store, User } from '../store/types.js'
import type { RecallBus } from './events.js'
import type { Ledger } from './ledger.js'
import type { Messenger } from './messenger.js'
import { fitBytes, firstName } from './text.js'
import { formatDay, formatTime, parseWhen } from './timeparse.js'

export interface AttendeeCard {
  personId?: string
  name: string
  email: string
  line1: string
  lastNote?: string
  lastNoteStatus?: string
  youOwe: string[]
  theyOwe: string[]
}

export interface NextMeeting {
  event: { id: string; title: string; start: string; end: string; location?: string; organizerSelf: boolean }
  minutesUntil: number
  attendees: AttendeeCard[]
}

export interface LateOption {
  id: string
  kind: 'push' | 'late_note'
  minutes: number
  label: string
  newStart?: string
  newEnd?: string
  conflictWith?: string
}

export class LateError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'conflict' | 'expired' | 'invalid' | 'changed') {
    super(message)
  }
}

const MIN = 60_000
const PERSONAL_DOMAINS = new Set(['gmail', 'googlemail', 'outlook', 'hotmail', 'yahoo', 'icloud', 'me', 'proton', 'protonmail', 'live', 'aol'])

export class Meetings {
  private sendTimers = new Map<string, NodeJS.Timeout>()

  constructor(
    private store: Store,
    private calendar: CalendarProvider,
    private mailer: Mailer,
    private ledger: Ledger,
    private bus: RecallBus,
    private opts: { lookaheadMinutes: number; undoWindowMs: number; noteSendDelayMs: number; now?: () => Date; messenger?: Messenger },
  ) {}

  private now() {
    return this.opts.now?.() ?? new Date()
  }

  /** The next timed meeting the wearer hasn't declined, within the lookahead window (or in progress). */
  async next(user: User): Promise<NextMeeting | null> {
    const now = this.now()
    const events = await this.calendar.listUpcoming(user.id, new Date(now.getTime() - 5 * MIN), new Date(now.getTime() + this.opts.lookaheadMinutes * MIN))
    const ev = events.find((e) => !e.allDay && e.selfResponse !== 'declined' && new Date(e.end) > now)
    if (!ev) return null
    // Telegram doesn't tell us the wearer's time zone (users start as UTC); their calendar does.
    if (ev.timeZone && user.tz === 'UTC' && ev.timeZone !== 'UTC') {
      await this.store.updateUser(user.id, { tz: ev.timeZone })
      user.tz = ev.timeZone
    }
    const people = await this.store.listPeople(user.id)
    const attendees: AttendeeCard[] = []
    for (const a of ev.attendees.filter((x) => !x.self)) {
      const byName = (n: string) => people.filter((p) => p.displayName.trim().toLowerCase() === n.trim().toLowerCase())
      // Email first; else a unique exact name match (people connected by QR have no email yet).
      const person = people.find((p) => p.email && p.email.toLowerCase() === a.email.toLowerCase()) ?? (a.name && byName(a.name).length === 1 ? byName(a.name)[0] : undefined)
      attendees.push(await this.card(user, a.name || a.email.split('@')[0], a.email, person))
    }
    return {
      event: { id: ev.id, title: ev.title, start: ev.start, end: ev.end, location: ev.location, organizerSelf: ev.organizerSelf },
      minutesUntil: Math.round((new Date(ev.start).getTime() - now.getTime()) / MIN),
      attendees,
    }
  }

  private async card(user: User, name: string, email: string, person?: Person): Promise<AttendeeCard> {
    if (!person) {
      const domain = email.split('@')[1]?.split('.')[0] ?? ''
      const org = PERSONAL_DOMAINS.has(domain) ? '' : domain
      return { name, email, line1: fitBytes(org ? `${name} · ${org}` : name), youOwe: [], theyOwe: [] }
    }
    const [memories, open] = await Promise.all([
      this.store.listMemories(user.id, person.id),
      this.store.listCommitments(user.id, { personId: person.id, status: 'open' }),
    ])
    const fmt = (c: Commitment) => fitBytes(c.dueAt ? `${c.what} (${formatDay(c.dueAt, user.tz)})` : c.what, 60)
    const label = [person.displayName, person.company, person.roleBadge].filter(Boolean).join(' · ')
    return {
      personId: person.id,
      name: person.displayName,
      email,
      line1: fitBytes(label),
      lastNote: memories[0] ? fitBytes(memories[0].content, 60) : undefined,
      lastNoteStatus: memories[0]?.consentStatus,
      youOwe: open.filter((c) => c.who === 'me').map(fmt),
      theyOwe: open.filter((c) => c.who === 'them').map(fmt),
    }
  }

  /** Options for "running late". Organiser: push (conflict-aware). Otherwise: notes to the organiser. */
  async lateOptions(user: User, eventId: string): Promise<{ event: CalEvent; options: LateOption[] }> {
    const event = await this.getEvent(user, eventId)
    const tz = user.tz
    const options: LateOption[] = []
    if (event.organizerSelf) {
      const start = new Date(event.start).getTime()
      const end = new Date(event.end).getTime()
      const following = (await this.calendar.listUpcoming(user.id, new Date(end - MIN), new Date(end + 3 * 60 * MIN))).filter(
        (f) => f.id !== event.id && !f.allDay && f.selfResponse !== 'declined',
      )
      const conflictFor = (newStart: number, newEnd: number) => following.find((f) => new Date(f.start).getTime() < newEnd && new Date(f.end).getTime() > newStart)
      for (const m of [10, 15]) {
        const ns = start + m * MIN
        const ne = end + m * MIN
        const c = conflictFor(ns, ne)
        options.push({
          id: `push${m}`,
          kind: 'push',
          minutes: m,
          newStart: new Date(ns).toISOString(),
          newEnd: new Date(ne).toISOString(),
          conflictWith: c?.title,
          label: fitBytes(c ? `Push ${m} → ${formatTime(ns, tz)} (hits ${c.title})` : `Push ${m} → ${formatTime(ns, tz)}`),
        })
      }
      // If both pushes collide, offer the largest push that still fits.
      if (options.every((o) => o.conflictWith)) {
        const nextStart = Math.min(...following.map((f) => new Date(f.start).getTime()))
        const fit = Math.floor((nextStart - end) / (5 * MIN)) * 5
        if (fit >= 5 && fit < 10) {
          options.unshift({ id: `push${fit}`, kind: 'push', minutes: fit, newStart: new Date(start + fit * MIN).toISOString(), newEnd: new Date(end + fit * MIN).toISOString(), label: fitBytes(`Push ${fit} → ${formatTime(start + fit * MIN, tz)} (fits)`) })
        }
      }
      options.push({ id: 'late10', kind: 'late_note', minutes: 10, label: 'Send "10 min late"' })
    } else {
      const org = firstName(event.attendees.find((a) => a.organizer)?.name || event.organizerEmail?.split('@')[0] || 'organiser')
      for (const m of [5, 10, 15]) options.push({ id: `late${m}`, kind: 'late_note', minutes: m, label: fitBytes(`Tell ${org}: ${m} min late`) })
    }
    return { event, options }
  }

  /** Stage an action. Nothing is written until confirm(). */
  async stage(user: User, eventId: string, optionId: string): Promise<{ action: Action; confirmText: string }> {
    const { event, options } = await this.lateOptions(user, eventId)
    const opt = options.find((o) => o.id === optionId)
    if (!opt) throw new LateError('unknown option', 'invalid')
    return this.stageOption(user, event, opt)
  }

  /** Stage a push by any number of minutes (voice: "push it twenty"). Organiser only. */
  async stagePush(user: User, eventId: string, minutes: number): Promise<{ action: Action; confirmText: string; conflictWith?: string }> {
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) throw new LateError('push must be 1–240 minutes', 'invalid')
    const { event, options } = await this.lateOptions(user, eventId)
    if (!event.organizerSelf) return this.stageLate(user, eventId, minutes)
    const preset = options.find((o) => o.kind === 'push' && o.minutes === minutes)
    if (preset) return { ...(await this.stageOption(user, event, preset)), conflictWith: preset.conflictWith }
    const ns = new Date(event.start).getTime() + minutes * MIN
    const ne = new Date(event.end).getTime() + minutes * MIN
    const opt: LateOption = { id: `push${minutes}`, kind: 'push', minutes, newStart: new Date(ns).toISOString(), newEnd: new Date(ne).toISOString(), label: '' }
    return this.stageOption(user, event, opt)
  }

  /** Stage a "running N min late" note to the organiser (or to guests if you organise it). */
  async stageLate(user: User, eventId: string, minutes: number): Promise<{ action: Action; confirmText: string }> {
    const m = Math.min(Math.max(Math.round(minutes) || 10, 1), 120)
    const event = await this.getEvent(user, eventId)
    return this.stageOption(user, event, { id: `late${m}`, kind: 'late_note', minutes: m, label: '' })
  }

  /** Stage "move to <time>" from a voice command. */
  async stageMoveTo(user: User, eventId: string, whenText: string): Promise<{ action: Action; confirmText: string }> {
    const event = await this.getEvent(user, eventId)
    if (!event.organizerSelf) throw new LateError('only the organiser can move this meeting', 'invalid')
    const when = parseWhen(whenText, this.now(), user.tz)
    if (!when) throw new LateError(`couldn't understand "${whenText}"`, 'invalid')
    const dur = new Date(event.end).getTime() - new Date(event.start).getTime()
    const opt: LateOption = { id: 'move', kind: 'push', minutes: Math.round((when.getTime() - new Date(event.start).getTime()) / MIN), newStart: when.toISOString(), newEnd: new Date(when.getTime() + dur).toISOString(), label: '' }
    return this.stageOption(user, event, opt, 'move_to')
  }

  private async stageOption(user: User, event: CalEvent, opt: LateOption, type: Action['type'] = opt.kind) {
    if (opt.kind === 'push') {
      const action = await this.store.createAction({
        userId: user.id,
        type,
        eventId: event.id,
        payload: { newStart: opt.newStart, newEnd: opt.newEnd, etag: event.etag, oldStart: event.start, oldEnd: event.end, title: event.title },
        status: 'pending',
      })
      const day = formatDay(opt.newStart!, user.tz) !== formatDay(event.start, user.tz) ? ` ${formatDay(opt.newStart!, user.tz)}` : ''
      return { action, confirmText: fitBytes(`Move "${event.title}" to${day} ${formatTime(opt.newStart!, user.tz)}?`, 120) }
    }
    // Not the organiser: tell the organiser. Organiser: tell every other guest.
    const recipients = event.organizerSelf
      ? event.attendees.filter((a) => !a.self && a.email)
      : [event.attendees.find((a) => a.organizer) ?? { email: event.organizerEmail ?? '', name: undefined }].filter((a) => a.email)
    if (!recipients.length) throw new LateError('no one to notify on this event', 'invalid')
    // Recipients who connected with the wearer on Recall get it on Telegram; everyone else by email.
    const people = await this.store.listPeople(user.id)
    const tg: { telegramId: number; name: string }[] = []
    const email: typeof recipients = []
    for (const r of recipients) {
      const p = people.find((x) => x.linkedUserId && x.email?.toLowerCase() === r.email.toLowerCase())
      const linked = p?.linkedUserId ? await this.store.getUser(p.linkedUserId) : undefined
      if (this.opts.messenger && linked?.telegramId) tg.push({ telegramId: linked.telegramId, name: p!.displayName })
      else email.push(r)
    }
    const greet = recipients.length === 1 ? `Hi ${firstName(recipients[0].name || '')}`.trim() : 'Hi all'
    const subject = `Running ${opt.minutes} min late: ${event.title}`
    const body = `${greet},\n\nSorry, I'm running about ${opt.minutes} minutes late for "${event.title}". On my way.\n\n${firstName(user.displayName)}`
    const telegramText = `⏱ ${user.displayName} is running about ${opt.minutes} min late for "${event.title}". On the way.`
    const to = email.map((r) => r.email).join(', ')
    const who = recipients.length === 1 ? firstName(recipients[0].name || recipients[0].email) : 'everyone'
    const via = tg.length && !email.length ? ' on Telegram' : ''
    const action = await this.store.createAction({ userId: user.id, type: 'late_note', eventId: event.id, payload: { to, subject, body, minutes: opt.minutes, title: event.title, telegram: tg, telegramText }, status: 'pending' })
    return { action, confirmText: fitBytes(`Tell ${who}${via} you're ${opt.minutes} min late?`, 120) }
  }

  async confirm(user: User, actionId: string): Promise<{ action: Action; resultText: string }> {
    const action = await this.ownedAction(user, actionId)
    if (action.status !== 'pending') throw new LateError(`action is ${action.status}`, 'invalid')
    const now = this.now()
    if (action.type === 'late_note') {
      const p = action.payload as { to: string; subject: string; body: string; title: string }
      // Email recipients get a Gmail draft now (sent after the undo window); Telegram ones are sent then too.
      const draftId = p.to ? await this.mailer.createDraft(user.id, p.to, p.subject, p.body) : undefined
      const done = await this.store.updateAction(action.id, { status: 'done', executedAt: now.toISOString(), undoDeadline: new Date(now.getTime() + this.opts.noteSendDelayMs).toISOString(), reversePayload: { draftId, sent: false } })
      // Delay the actual send so the 5-second lens undo can cancel it.
      this.sendTimers.set(action.id, setTimeout(() => void this.sendLateNote(user.id, action.id), this.opts.noteSendDelayMs))
      await this.ledger.append(user.id, 'late_note.queued', { actionId: action.id, eventId: action.eventId })
      return { action: done, resultText: 'Note queued · sending…' }
    }
    const p = action.payload as { newStart: string; newEnd: string; etag: string; title: string }
    let patched: CalEvent
    try {
      patched = await this.calendar.patchTimes(user.id, action.eventId, p.newStart, p.newEnd, p.etag)
    } catch (err) {
      if (err instanceof EtagMismatchError) {
        await this.store.updateAction(action.id, { status: 'failed' })
        throw new LateError('the meeting changed since you looked — try again', 'changed')
      }
      throw err
    }
    // Read back: confirm the calendar actually holds the new time.
    const check = await this.calendar.getEvent(user.id, action.eventId)
    if (new Date(check.start).getTime() !== new Date(p.newStart).getTime()) {
      await this.store.updateAction(action.id, { status: 'failed' })
      throw new LateError('calendar did not accept the change', 'conflict')
    }
    const done = await this.store.updateAction(action.id, {
      status: 'done',
      executedAt: now.toISOString(),
      undoDeadline: new Date(now.getTime() + this.opts.undoWindowMs).toISOString(),
      reversePayload: { start: (action.payload as { oldStart: string }).oldStart, end: (action.payload as { oldEnd: string }).oldEnd, etag: patched.etag },
    })
    await this.ledger.append(user.id, 'calendar.moved', { actionId: action.id, eventId: action.eventId, to: p.newStart })
    return { action: done, resultText: fitBytes(`Moved → ${formatTime(p.newStart, user.tz)} · guests notified`, 120) }
  }

  async undo(user: User, actionId: string): Promise<{ action: Action; resultText: string }> {
    const action = await this.ownedAction(user, actionId)
    if (action.status !== 'done') throw new LateError(`action is ${action.status}`, 'invalid')
    if (action.undoDeadline && new Date(action.undoDeadline) < this.now()) throw new LateError('undo window has passed', 'expired')
    const rev = action.reversePayload ?? {}
    if (action.type === 'late_note') {
      if (rev.sent) throw new LateError('note already sent', 'expired')
      clearTimeout(this.sendTimers.get(action.id))
      this.sendTimers.delete(action.id)
      if (rev.draftId) await this.mailer.deleteDraft(user.id, String(rev.draftId))
      const undone = await this.store.updateAction(action.id, { status: 'undone', undoneAt: this.now().toISOString() })
      await this.ledger.append(user.id, 'late_note.cancelled', { actionId: action.id })
      return { action: undone, resultText: 'Cancelled · nothing sent' }
    }
    try {
      await this.calendar.patchTimes(user.id, action.eventId, String(rev.start), String(rev.end), String(rev.etag))
    } catch (err) {
      if (err instanceof EtagMismatchError) throw new LateError('the meeting changed again — undo it in Calendar', 'changed')
      throw err
    }
    const undone = await this.store.updateAction(action.id, { status: 'undone', undoneAt: this.now().toISOString() })
    await this.ledger.append(user.id, 'calendar.move_undone', { actionId: action.id, eventId: action.eventId })
    return { action: undone, resultText: fitBytes(`Undone · back to ${formatTime(String(rev.start), user.tz)}`, 120) }
  }

  private async sendLateNote(userId: string, actionId: string) {
    this.sendTimers.delete(actionId)
    const action = await this.store.getAction(actionId)
    if (!action || action.status !== 'done' || action.reversePayload?.sent) return
    try {
      if (action.reversePayload?.draftId) await this.mailer.sendDraft(userId, String(action.reversePayload.draftId))
      const p = action.payload as { telegram?: { telegramId: number }[]; telegramText?: string }
      for (const r of p.telegram ?? []) await this.opts.messenger?.send(r.telegramId, { text: p.telegramText ?? '' })
      await this.store.updateAction(actionId, { reversePayload: { ...action.reversePayload, sent: true, sentAt: this.now().toISOString() } })
      await this.ledger.append(userId, 'late_note.sent', { actionId, eventId: action.eventId })
      this.bus.emit('late.sent', { userId, eventId: action.eventId, to: [String((action.payload as { to: string }).to), ...(p.telegram ?? []).map((r) => `telegram:${r.telegramId}`)].filter(Boolean).join(', ') })
    } catch (err) {
      console.error('[meetings] sending late note failed', err)
      await this.store.updateAction(actionId, { status: 'failed' })
    }
  }

  /** For tests and graceful shutdown: send any queued notes now. */
  async flushQueuedNotes() {
    const ids = [...this.sendTimers.keys()]
    for (const id of ids) {
      clearTimeout(this.sendTimers.get(id))
      const a = await this.store.getAction(id)
      if (a) await this.sendLateNote(a.userId, id)
    }
  }

  private async ownedAction(user: User, id: string) {
    const action = await this.store.getAction(id)
    if (!action || action.userId !== user.id) throw new LateError('action not found', 'not_found')
    return action
  }

  private async getEvent(user: User, eventId: string) {
    try {
      return await this.calendar.getEvent(user.id, eventId)
    } catch {
      throw new LateError('event not found', 'not_found')
    }
  }
}
