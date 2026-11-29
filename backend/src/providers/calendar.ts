export interface Attendee {
  email: string
  name?: string
  self?: boolean
  organizer?: boolean
  responseStatus?: string
}

export interface CalEvent {
  id: string
  etag: string
  title: string
  start: string
  end: string
  timeZone?: string
  allDay: boolean
  organizerEmail?: string
  organizerSelf: boolean
  attendees: Attendee[]
  location?: string
  /** The wearer's own response, if they are an attendee. */
  selfResponse?: string
}

export class EtagMismatchError extends Error {
  constructor() {
    super('event changed since it was read (etag mismatch)')
  }
}

export interface CalendarProvider {
  listUpcoming(userId: string, from: Date, to: Date): Promise<CalEvent[]>
  getEvent(userId: string, eventId: string): Promise<CalEvent>
  /** Move an event; fails with EtagMismatchError if it changed since `etag`. Notifies guests. */
  patchTimes(userId: string, eventId: string, start: string, end: string, etag: string): Promise<CalEvent>
}

// ---------------------------------------------------------------------------
// Google Calendar (REST)
// ---------------------------------------------------------------------------

type TokenSource = (userId: string) => Promise<string>

interface GEvent {
  id: string
  etag: string
  summary?: string
  location?: string
  start: { dateTime?: string; date?: string; timeZone?: string }
  end: { dateTime?: string; date?: string; timeZone?: string }
  organizer?: { email?: string; self?: boolean }
  attendees?: { email: string; displayName?: string; self?: boolean; organizer?: boolean; responseStatus?: string }[]
  status?: string
}

function fromGoogle(e: GEvent): CalEvent {
  const allDay = !e.start.dateTime
  const self = e.attendees?.find((a) => a.self)
  return {
    id: e.id,
    etag: e.etag,
    title: e.summary || '(no title)',
    start: e.start.dateTime ?? `${e.start.date}T00:00:00Z`,
    end: e.end.dateTime ?? `${e.end.date}T00:00:00Z`,
    timeZone: e.start.timeZone,
    allDay,
    organizerEmail: e.organizer?.email,
    organizerSelf: Boolean(e.organizer?.self),
    attendees: (e.attendees ?? []).map((a) => ({ email: a.email, name: a.displayName, self: a.self, organizer: a.organizer, responseStatus: a.responseStatus })),
    location: e.location,
    selfResponse: self?.responseStatus,
  }
}

export class GoogleCalendar implements CalendarProvider {
  private base = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  constructor(private token: TokenSource, private fetchImpl: typeof fetch = fetch) {}

  private async call(userId: string, path: string, init: RequestInit = {}) {
    const res = await this.fetchImpl(`${this.base}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await this.token(userId)}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    })
    if (res.status === 412) throw new EtagMismatchError()
    if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res.json()
  }

  async listUpcoming(userId: string, from: Date, to: Date) {
    const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '20' })
    const data = (await this.call(userId, `?${q}`)) as { items?: GEvent[]; timeZone?: string }
    return (data.items ?? []).filter((e) => e.status !== 'cancelled').map((e) => {
      const ev = fromGoogle(e)
      return ev.timeZone || !data.timeZone ? ev : { ...ev, timeZone: data.timeZone }
    })
  }

  async getEvent(userId: string, eventId: string) {
    return fromGoogle((await this.call(userId, `/${encodeURIComponent(eventId)}`)) as GEvent)
  }

  async patchTimes(userId: string, eventId: string, start: string, end: string, etag: string) {
    const current = await this.getEvent(userId, eventId)
    const tz = current.timeZone
    const body = { start: { dateTime: start, ...(tz ? { timeZone: tz } : {}) }, end: { dateTime: end, ...(tz ? { timeZone: tz } : {}) } }
    const patched = await this.call(userId, `/${encodeURIComponent(eventId)}?sendUpdates=all`, {
      method: 'PATCH',
      headers: { 'If-Match': etag },
      body: JSON.stringify(body),
    })
    return fromGoogle(patched as GEvent)
  }
}

// ---------------------------------------------------------------------------
// Fake calendar (tests + DEMO_MODE). Behaves like Google: etags change on write.
// ---------------------------------------------------------------------------

export class FakeCalendar implements CalendarProvider {
  events = new Map<string, CalEvent>()
  notifications: { eventId: string; start: string }[] = []
  private version = 1

  add(e: Omit<CalEvent, 'etag'>) {
    const ev = { ...e, etag: `"v${this.version++}"` }
    this.events.set(ev.id, ev)
    return ev
  }

  async listUpcoming(_userId: string, from: Date, to: Date) {
    return [...this.events.values()]
      .filter((e) => new Date(e.end) > from && new Date(e.start) < to)
      .sort((a, b) => a.start.localeCompare(b.start))
  }

  async getEvent(_userId: string, eventId: string) {
    const e = this.events.get(eventId)
    if (!e) throw new Error('event not found')
    return { ...e }
  }

  async patchTimes(_userId: string, eventId: string, start: string, end: string, etag: string) {
    const e = this.events.get(eventId)
    if (!e) throw new Error('event not found')
    if (e.etag !== etag) throw new EtagMismatchError()
    const next = { ...e, start, end, etag: `"v${this.version++}"` }
    this.events.set(eventId, next)
    this.notifications.push({ eventId, start })
    return { ...next }
  }
}

/** Seed a realistic Daos Week day relative to `now`. Used by DEMO_MODE. */
export function seedDemoCalendar(cal: FakeCalendar, now = new Date(), selfEmail = 'megh@recall.demo') {
  const at = (min: number) => new Date(now.getTime() + min * 60_000).toISOString()
  cal.add({
    id: 'demo-design-review',
    title: 'Design review',
    start: at(8),
    end: at(38),
    allDay: false,
    organizerEmail: selfEmail,
    organizerSelf: true,
    attendees: [
      { email: selfEmail, name: 'Megh', self: true, organizer: true, responseStatus: 'accepted' },
      { email: 'sarah@layerzero.example', name: 'Sarah K', responseStatus: 'accepted' },
      { email: 'mira@daoshub.example', name: 'Mira T', responseStatus: 'needsAction' },
    ],
    location: 'Daos Hub, Floor 51',
    selfResponse: 'accepted',
  })
  cal.add({
    id: 'demo-intro-raj',
    title: 'Intro with Raj',
    start: at(55),
    end: at(85),
    allDay: false,
    organizerEmail: 'raj@daoshub.example',
    organizerSelf: false,
    attendees: [
      { email: 'raj@daoshub.example', name: 'Raj P', organizer: true, responseStatus: 'accepted' },
      { email: selfEmail, name: 'Megh', self: true, responseStatus: 'accepted' },
    ],
    location: 'Daos Hub, Floor 52',
    selfResponse: 'accepted',
  })
}
