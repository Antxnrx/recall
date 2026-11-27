import type { Store, User } from '../store/types.js'
import { GoogleNotConnectedError } from './googleAuth.js'
import type { Meetings } from './meetings.js'
import type { Messenger } from './messenger.js'
import { formatTime } from './timeparse.js'

const DUE_WINDOW_MS = 3 * 60 * 60_000

/**
 * Bot nudges, run once a minute:
 *  - T-10: "Design review in 9 min" with who's coming and open promises.
 *  - Promises you owe that fall due in the next 3 hours, with a Done button.
 * Each nudge is sent once per process (a restart may repeat one).
 */
export class Nudges {
  private sent = new Set<string>()

  constructor(
    private store: Store,
    private meetings: Meetings,
    private messenger: Messenger,
    private opts: { miniAppUrl: string; demoMode: boolean; now: () => Date },
  ) {}

  async tick(): Promise<number> {
    let n = 0
    for (const user of await this.store.listUsers()) {
      if (!user.telegramId) continue
      try {
        n += await this.meeting(user)
        n += await this.dues(user)
      } catch (err) {
        if (!(err instanceof GoogleNotConnectedError)) console.warn('[nudges]', user.id, (err as Error).message)
      }
    }
    return n
  }

  private async meeting(user: User) {
    // Demo: one shared fake calendar, so only the demo wearer (who has a calendar email) gets meeting nudges.
    if (this.opts.demoMode ? !user.googleEmail : !user.googleTokensEnc) return 0
    const m = await this.meetings.next(user)
    if (!m || m.minutesUntil <= 0 || m.minutesUntil > 10) return 0
    const key = `meet:${user.id}:${m.event.id}:${m.event.start}`
    if (this.sent.has(key)) return 0
    this.sent.add(key)
    const lines = [`⏰ ${m.event.title} in ${m.minutesUntil} min${m.event.location ? ` · ${m.event.location}` : ''}`]
    for (const a of m.attendees.slice(0, 5)) {
      const owe = [...a.youOwe.slice(0, 1).map((w) => `you owe: ${w}`), ...a.theyOwe.slice(0, 1).map((w) => `they owe: ${w}`)].join(' · ')
      lines.push(`• ${a.name}${owe ? ` — ${owe}` : a.lastNote ? ` — ${a.lastNote}` : ''}`)
    }
    lines.push('', 'Running late? Tap the glasses.')
    await this.messenger.send(user.telegramId!, { text: lines.join('\n'), buttons: [[{ text: 'Open Recall', webApp: this.opts.miniAppUrl }]] })
    return 1
  }

  private async dues(user: User) {
    const now = this.opts.now().getTime()
    let n = 0
    for (const c of await this.store.listCommitments(user.id, { status: 'open' })) {
      if (c.who !== 'me' || !c.dueAt) continue
      const due = new Date(c.dueAt).getTime()
      if (due < now || due - now > DUE_WINDOW_MS) continue
      const key = `due:${c.id}`
      if (this.sent.has(key)) continue
      this.sent.add(key)
      const person = c.personId ? await this.store.getPerson(c.personId) : undefined
      await this.messenger.send(user.telegramId!, {
        text: `⏳ Due ${formatTime(c.dueAt, user.tz)}: ${c.what}${person ? ` — for ${person.displayName}` : ''}`,
        buttons: [[{ text: '✓ Done', callback: `cm:done:${c.id}` }]],
      })
      n++
    }
    return n
  }
}
