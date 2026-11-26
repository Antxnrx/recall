import * as chrono from 'chrono-node'

const WORD_NUMBERS: Record<string, number> = {
  five: 5, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, 'twenty-five': 25, thirty: 30, 'half an hour': 30, 'an hour': 60, 'one hour': 60, forty: 40, 'forty five': 45, 'forty-five': 45,
}

/** "ten", "15", "half an hour" → minutes. Returns undefined when nothing matches. */
export function parseMinutes(text: string): number | undefined {
  const t = text.toLowerCase()
  const digits = t.match(/\b(\d{1,3})\s*(?:min|mins|minutes|m\b)?/)
  if (digits) return Number(digits[1])
  for (const [word, n] of Object.entries(WORD_NUMBERS).sort((a, b) => b[0].length - a[0].length)) {
    if (new RegExp(`\\b${word}\\b`).test(t)) return n
  }
  return undefined
}

/** Offset in minutes of `tz` from UTC at `date` (e.g. Asia/Kolkata → 330). */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return Math.round((asUtc - date.getTime()) / 60_000)
}

/** Deterministic natural-language time ("tomorrow at ten", "Friday 3pm") in the user's timezone. */
export function parseWhen(text: string, ref: Date, tz: string): Date | undefined {
  const offset = tzOffsetMinutes(ref, tz)
  const results = chrono.parse(text, { instant: ref, timezone: offset }, { forwardDate: true })
  return results[0]?.start.date()
}

export function formatTime(iso: string | number | Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}

export function formatDay(iso: string | number | Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso))
}
