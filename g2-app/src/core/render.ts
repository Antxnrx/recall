import type { State } from './machine'
import { block, fitBytes, line } from './text'

/** What the three text containers show. Title is brightest, footer dimmest. */
export interface View {
  title: string
  body: string
  footer: string
}

const BOT = import.meta.env?.VITE_BOT_USERNAME || 'RecallNextMovebot'

/** A bar of `cells` blocks, `filled` of them solid (■ and · are both in the G2 font). */
export const bar = (filled: number, cells: number) => '■'.repeat(Math.max(0, Math.min(cells, filled))) + '·'.repeat(Math.max(0, cells - Math.max(0, Math.min(cells, filled))))

/** Live mic level meter: speech typically peaks around 0.3-0.6 RMS after the gain below. */
export const meter = (level = 0, cells = 16) => bar(Math.round(Math.sqrt(level) * cells), cells)

/** "Working" dots that walk, so a slow server reads as busy rather than stuck. */
const DOTS = ['·', '· ·', '· · ·', '  · ·', '    ·', '']
export const dots = (frame = 0) => DOTS[frame % DOTS.length]

export function render(s: State): View {
  switch (s.name) {
    case 'booting':
      return { title: 'RECALL', body: 'Starting…', footer: '' }
    case 'pairing':
      return { title: 'PAIR RECALL', body: block([`Send this to @${BOT} on Telegram:`, '', `/pair ${s.code}`]), footer: 'Code expires in 10 min · 2× tap: exit' }
    case 'idle':
      return { title: 'RECALL', body: 'No meetings in the next hour.', footer: 'hold: add a note · tap: refresh' }
    case 'next': {
      const m = s.meeting
      const when = s.meeting.minutesUntil <= 0 ? 'NOW' : `${m.minutesUntil} min`
      const people = m.attendees.length === 1 ? '1 person' : `${m.attendees.length} people`
      return {
        title: line(`NEXT · ${when}`),
        body: block([line(m.event.title), line(`${people}${m.event.location ? ` · ${m.event.location}` : ''}`)]),
        footer: m.attendees.length ? 'tap: late · ↓ people · hold: note' : 'tap: late · hold: note',
      }
    }
    case 'attendee': {
      const a = s.meeting.attendees[s.index]
      if (!a) return { title: 'NO ONE', body: '', footer: '2× tap: back' }
      // The G2 font has ● and ○ but no ✓ or ✎ (checked in the simulator), so: ● approved, ○ waiting, words for edited.
      const status = a.lastNoteStatus === 'approved' ? ' ●' : a.lastNoteStatus === 'edited' ? ' (edited)' : a.lastNoteStatus === 'pending' ? ' ○' : ''
      const lines = [a.lastNote ? line(`Last: ${a.lastNote}${status}`) : 'No notes yet']
      for (const w of a.youOwe.slice(0, 2)) lines.push(line(`You owe: ${w}`))
      for (const w of a.theyOwe.slice(0, 2)) lines.push(line(`They owe: ${w}`))
      const shareable = a.personId && a.youOwe.length + a.theyOwe.length > 0
      return { title: line(`${s.index + 1}/${s.meeting.attendees.length} · ${a.line1}`), body: block(lines), footer: shareable ? 'tap: Same Card · hold: note · ↓ next' : '↓ next · ↑ back · hold: add note' }
    }
    case 'late':
      return {
        title: 'RUNNING LATE?',
        body: block(s.options.map((o, i) => `${i === s.cursor ? '▶' : ' '} ${fitBytes(o.label, 58)}`)),
        footer: 'tap: choose · hold: say it · 2×: back',
      }
    case 'confirm':
      return { title: 'CONFIRM', body: block([s.text]), footer: 'tap: yes · 2× tap: cancel' }
    case 'undo':
      // The undo window drains visibly: one block per second left.
      return { title: 'DONE', body: block([s.text, '', bar(s.secondsLeft, s.totalSeconds ?? s.secondsLeft)]), footer: `tap: UNDO (${s.secondsLeft})` }
    case 'listening':
      return {
        // The dot blinks like a recording light; the meter moves with your voice.
        title: line(`${s.seconds % 2 ? '○' : '●'} LISTENING · ${s.seconds}s`),
        body: block([meter(s.level), '', ...(s.mode === 'note' ? ['Only your voice is kept.', 'Release to finish.'] : ['Say "push 20"', 'or "tell them 10 late".'])]),
        footer: '2× tap: cancel',
      }
    case 'processing':
      return { title: 'RECALL', body: block(['Working', dots(s.frame)]), footer: '' }
    case 'note':
      return { title: line(s.lines[0] ?? 'SAVE NOTE?'), body: block(s.lines.slice(1)), footer: 'tap: save · 2× tap: discard' }
    case 'sameCard':
      return { title: line(s.card.title), body: block(s.card.lines.length ? s.card.lines : ['Nothing agreed yet']), footer: line(s.card.footer) }
    case 'message':
      return { title: 'RECALL', body: block([s.text]), footer: '' }
  }
}
