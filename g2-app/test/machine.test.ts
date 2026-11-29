import { describe, expect, it } from 'vitest'
import { CreateStartUpPageContainer, TextContainerProperty, validateEvenHubPageContainer } from '@evenrealities/even_hub_sdk'
import { MAX_LISTEN_SECONDS, reduce, type Event, type State } from '../src/core/machine'
import { render } from '../src/core/render'
import { Capture } from '../src/core/capture'
import { CONTAINERS } from '../src/core/page'
import { utf8Len } from '../src/core/text'
import type { Meeting } from '../src/core/types'

const meeting: Meeting = {
  event: { id: 'ev1', title: 'Design review', start: '2026-11-30T10:08:00Z', end: '2026-11-30T10:38:00Z', location: 'Daos Hub, Floor 51', organizerSelf: true },
  minutesUntil: 8,
  attendees: [
    { personId: 'p1', name: 'Sarah K', email: 's@x', line1: 'Sarah K · LayerZero · Protocol', lastNote: 'ships in March', lastNoteStatus: 'approved', youOwe: ['send the audit report (Fri 4 Dec)'], theyOwe: ['intro to Raj'] },
    { name: 'Mira T', email: 'm@x', line1: 'Mira T · no notes yet', youOwe: [], theyOwe: [] },
  ],
}

const g = (gesture: Extract<Event, { type: 'gesture' }>['gesture']): Event => ({ type: 'gesture', gesture })

function run(start: State, events: Event[]) {
  let s = start
  const effects: unknown[] = []
  for (const e of events) {
    const out = reduce(s, e)
    s = out.state
    effects.push(...out.effects)
  }
  return { s, effects }
}

describe('state machine', () => {
  it('boot → pairing → paired → next meeting', () => {
    const { s, effects } = run({ name: 'booting' }, [{ type: 'pairingStarted', code: 'ABC234' }, { type: 'refresh' }, { type: 'paired' }, { type: 'nextLoaded', meeting }])
    expect(s).toEqual({ name: 'next', meeting })
    expect(effects).toEqual([{ type: 'pollPairing' }, { type: 'loadNext' }])
  })

  it('running late: next → options → choose Push 15 → confirm → undo countdown → home', () => {
    const options = [
      { id: 'push10', kind: 'push' as const, minutes: 10, label: 'Push 10 → 14:18' },
      { id: 'push15', kind: 'push' as const, minutes: 15, label: 'Push 15 → 14:23' },
    ]
    const r1 = run({ name: 'next', meeting }, [g('click')])
    expect(r1.effects).toEqual([{ type: 'loadOptions', eventId: 'ev1' }])
    const r2 = run(r1.s, [{ type: 'optionsLoaded', options }, g('swipeDown'), g('click')])
    expect(r2.effects).toEqual([{ type: 'stage', eventId: 'ev1', optionId: 'push15' }])
    const r3 = run(r2.s, [{ type: 'staged', actionId: 'a1', text: 'Move "Design review" to 14:23?' }])
    expect(r3.s.name).toBe('confirm')
    const r4 = run(r3.s, [g('click')])
    expect(r4.effects).toEqual([{ type: 'confirm', actionId: 'a1' }])
    const r5 = run(r4.s, [{ type: 'confirmed', actionId: 'a1', text: 'Moved → 14:23 · guests notified', undoSeconds: 5 }])
    expect(r5.s).toMatchObject({ name: 'undo', actionId: 'a1', secondsLeft: 5 })
    expect(render(r5.s).footer).toBe('tap: UNDO (5)')
    const r6 = run(r5.s, [{ type: 'tick' }, { type: 'tick' }, { type: 'tick' }, { type: 'tick' }, { type: 'tick' }])
    expect(r6.s).toEqual({ name: 'next', meeting })
    expect(r6.effects).toEqual([{ type: 'loadNext' }])
  })

  it('undo within the window calls the API', () => {
    const { effects } = run({ name: 'undo', meeting, actionId: 'a1', text: 'Moved', secondsLeft: 3 }, [g('click')])
    expect(effects).toEqual([{ type: 'undo', actionId: 'a1' }])
  })

  it('double-tap on confirm cancels without writing', () => {
    const { s, effects } = run({ name: 'confirm', meeting, actionId: 'a1', text: 'Move?' }, [g('doubleClick')])
    expect(effects).toEqual([])
    expect(s).toMatchObject({ name: 'message', text: 'Cancelled · nothing changed' })
  })

  it('attendee cards: swipe through people, hold to note about the selected person', () => {
    const r = run({ name: 'next', meeting }, [g('swipeDown')])
    expect(r.s).toMatchObject({ name: 'attendee', index: 0 })
    const v = render(r.s)
    expect(v.title).toBe('1/2 · Sarah K · LayerZero · Protocol')
    expect(v.body).toContain('Last: ships in March ●')
    expect(v.body).toContain('You owe: send the audit report (Fri 4 Dec)')
    const r2 = run(r.s, [g('longPress')])
    expect(r2.s).toMatchObject({ name: 'listening', mode: 'note', personId: 'p1' })
    const capId = (r2.s as { captureId: string }).captureId
    expect(r2.effects).toEqual([{ type: 'capture', state: 'listening', captureId: capId }, { type: 'micStart', captureId: capId }])
  })

  it('Same Card on the lens: tap an attendee with promises → card → tap to lock → waiting; 2× back', () => {
    const card = { cardId: 'sc1', title: 'SAME CARD · SARAH K', lines: ['You: send the audit report (Fri 4 Dec)', 'Sarah: intro to Raj'], status: 'open' as const, footer: 'tap: lock · 2× tap: back', linked: true }
    const att = run({ name: 'next', meeting }, [g('swipeDown')]).s
    expect(render(att).footer).toBe('tap: Same Card · hold: note · ↓ next')
    const open = run(att, [g('click')])
    expect(open.effects).toEqual([{ type: 'openSameCard', personId: 'p1', eventId: 'ev1' }])
    const shown = run(open.s, [{ type: 'sameCardLoaded', card }])
    expect(shown.s).toMatchObject({ name: 'sameCard', index: 0 })
    expect(render(shown.s)).toEqual({ title: 'SAME CARD · SARAH K', body: 'You: send the audit report (Fri 4 Dec)\nSarah: intro to Raj', footer: 'tap: lock · 2× tap: back' })
    const lock = run(shown.s, [g('click')])
    expect(lock.effects).toEqual([{ type: 'lockSameCard', cardId: 'sc1' }])
    const waiting = run(lock.s, [{ type: 'sameCardLoaded', card: { ...card, status: 'waiting', footer: 'Locked · waiting for Sarah' } }])
    // While waiting, a refresh re-opens the card; when the other side has locked, the lens shows it.
    const polled = run(waiting.s, [{ type: 'refresh' }])
    expect(polled.effects).toEqual([expect.objectContaining({ type: 'openSameCard' })])
    const nowLocked = run(waiting.s, [{ type: 'sameCardLoaded', card: { ...card, status: 'locked', footer: 'Locked by both' } }])
    expect(nowLocked.s).toMatchObject({ name: 'sameCard', card: { status: 'locked' } })
    expect(render(waiting.s).footer).toBe('Locked · waiting for Sarah')
    expect(run(waiting.s, [g('click')]).effects).toEqual([]) // already locked: tap does nothing
    expect(run(waiting.s, [g('doubleClick')]).s).toMatchObject({ name: 'attendee', index: 0 })
  })

  it('Same Card needs a known person with promises', () => {
    const mira = run({ name: 'attendee', meeting, index: 1 }, [g('click')])
    expect(mira.effects).toEqual([])
    expect(mira.s).toMatchObject({ name: 'message', text: 'No promises to share yet' })
    expect(render({ name: 'attendee', meeting, index: 1 }).footer).toBe('↓ next · ↑ back · hold: add note')
  })

  it('hold-to-talk: release sends audio; double-tap cancels and keeps nothing', () => {
    const start = run({ name: 'next', meeting }, [g('longPress')]).s as Extract<State, { name: 'listening' }>
    const sent = run(start, [g('longPressRelease')])
    expect(sent.s.name).toBe('processing')
    expect(sent.effects).toEqual([{ type: 'micStop', send: true, mode: 'note', captureId: start.captureId, eventId: 'ev1', personId: undefined }])
    const cancelled = run(start, [g('doubleClick')])
    expect(cancelled.effects).toEqual([{ type: 'micStop', send: false, mode: 'note', captureId: start.captureId, eventId: 'ev1', personId: undefined }, { type: 'capture', state: 'off', captureId: start.captureId }])
    expect(cancelled.s).toMatchObject({ name: 'message', text: 'Cancelled · nothing kept' })
  })

  it(`auto-stops after ${MAX_LISTEN_SECONDS} seconds`, () => {
    const start = run({ name: 'idle' }, [g('longPress')]).s
    const { s, effects } = run(start, Array.from({ length: MAX_LISTEN_SECONDS }, () => ({ type: 'tick' }) as Event))
    expect(s.name).toBe('processing')
    expect(effects.at(-1)).toMatchObject({ type: 'micStop', send: true })
  })

  it('a decline from across the table stops listening and discards a proposed note', () => {
    const listening = run({ name: 'next', meeting }, [g('longPress')]).s as Extract<State, { name: 'listening' }>
    const r = run(listening, [{ type: 'declined', byName: 'Sarah' }])
    expect(r.s).toMatchObject({ name: 'message', text: 'Sarah asked: no notes · discarded' })
    expect(r.effects).toEqual([{ type: 'micStop', send: false, mode: 'note', captureId: listening.captureId }, { type: 'capture', state: 'off', captureId: listening.captureId }])
    const r2 = run({ name: 'note', meeting, noteId: 'n1', lines: ['SAVE ABOUT SARAH K?'] }, [{ type: 'declined', byName: 'Sarah' }])
    expect(r2.effects).toEqual([{ type: 'discardNote', noteId: 'n1' }])
  })

  it('voice results route to confirm / note / message', () => {
    expect(run({ name: 'processing', meeting }, [{ type: 'voiceResult', result: { kind: 'confirm', actionId: 'a2', confirmText: 'Move?' } }]).s.name).toBe('confirm')
    expect(run({ name: 'processing', meeting }, [{ type: 'voiceResult', result: { kind: 'note', noteId: 'n1', lines: ['SAVE ABOUT SARAH K?', 'LayerZero'], dropped: 0 } }]).s.name).toBe('note')
    expect(run({ name: 'processing', meeting }, [{ type: 'voiceResult', result: { kind: 'declined', byName: 'Sarah' } }]).s).toMatchObject({ name: 'message', text: 'Sarah asked: no notes · discarded' })
  })

  it('note: tap saves, double-tap discards', () => {
    expect(run({ name: 'note', meeting, noteId: 'n1', lines: [] }, [g('click')]).effects).toEqual([{ type: 'saveNote', noteId: 'n1' }])
    expect(run({ name: 'note', meeting, noteId: 'n1', lines: [] }, [g('doubleClick')]).effects).toEqual([{ type: 'discardNote', noteId: 'n1' }])
  })

  it('root double-tap exits (store QA requirement)', () => {
    expect(run({ name: 'next', meeting }, [g('doubleClick')]).effects).toEqual([{ type: 'exit' }])
    expect(run({ name: 'idle' }, [g('doubleClick')]).effects).toEqual([{ type: 'exit' }])
    expect(run({ name: 'pairing', code: 'X' }, [g('doubleClick')]).effects).toEqual([{ type: 'exit' }])
  })

  it('returning to the foreground abandons a capture and refreshes otherwise', () => {
    const listening = run({ name: 'next', meeting }, [g('longPress')]).s
    expect(run(listening, [{ type: 'foreground' }]).s).toMatchObject({ name: 'message', text: 'Paused · nothing kept' })
    expect(run({ name: 'next', meeting }, [{ type: 'foreground' }]).effects).toEqual([{ type: 'loadNext' }])
  })
})

describe('rendering fits the G2 display', () => {
  const longMeeting: Meeting = {
    ...meeting,
    event: { ...meeting.event, title: 'Quarterly partnership review with the LayerZero and Daos Hub teams (all hands)', location: 'Business Central Tower B, Floor 51, Dubai Internet City' },
    attendees: Array.from({ length: 12 }, (_, i) => ({ name: `Person ${i}`, email: `p${i}@x`, line1: `Person ${i} · A very long company name indeed · Protocol`, lastNote: 'x'.repeat(200), youOwe: ['y'.repeat(120), 'z'.repeat(120)], theyOwe: ['w'.repeat(120)] })),
  }
  const states: State[] = [
    { name: 'booting' },
    { name: 'pairing', code: 'ABC234' },
    { name: 'idle' },
    { name: 'next', meeting: longMeeting },
    { name: 'attendee', meeting: longMeeting, index: 3 },
    { name: 'late', meeting: longMeeting, cursor: 1, options: [{ id: 'push10', kind: 'push', minutes: 10, label: 'Push 10 → 14:18 (hits Some extremely long meeting title)' }, { id: 'late10', kind: 'late_note', minutes: 10, label: 'Send "10 min late"' }] },
    { name: 'confirm', actionId: 'a', text: 'Move "' + 'x'.repeat(300) + '" to 14:23?' },
    { name: 'undo', actionId: 'a', text: 'Moved → 14:23 · guests notified', secondsLeft: 5 },
    { name: 'listening', mode: 'note', captureId: 'c', seconds: 7 },
    { name: 'processing' },
    { name: 'note', noteId: 'n', lines: ['SAVE ABOUT SARAH K?', 'LayerZero · ships in March', 'You owe: send the audit report (Fri 4 Dec)'] },
    { name: 'message', text: 'Sarah asked: no notes · discarded', secondsLeft: 3 },
    { name: 'sameCard', meeting: longMeeting, index: 0, card: { cardId: 'c', title: 'SAME CARD · ' + 'X'.repeat(80), lines: Array.from({ length: 6 }, (_, i) => `You: ${'y'.repeat(70)} ${i}`), status: 'waiting', footer: 'Locked · waiting for Sarah', linked: true } },
  ]
  it.each(states.map((s) => [s.name, s] as const))('%s stays within byte budgets', (_n, s) => {
    const v = render(s)
    expect(utf8Len(v.title)).toBeLessThanOrEqual(63)
    expect(utf8Len(v.footer)).toBeLessThanOrEqual(63)
    expect(utf8Len(v.body)).toBeLessThanOrEqual(900)
  })

  // Glyphs checked by rendering them in evenhub-simulator 0.9.5: these draw; ✓ ✔ ✎ ✗ ☑ ◦ render as nothing.
  const LENS_SAFE = new Set([...'·…→▶○●★◆■•↓↑×“”'])
  const unsafe = (t: string) => [...t].filter((ch) => ch.charCodeAt(0) > 126 && !LENS_SAFE.has(ch))
  it.each(states.map((s) => [s.name, s] as const))('%s uses only glyphs the G2 font can draw', (_n, s) => {
    const v = render(s)
    expect(unsafe(v.title + v.body + v.footer)).toEqual([])
  })
  it('consent markers on attendee cards are drawable', () => {
    for (const status of ['approved', 'edited', 'pending', 'private']) {
      const m: Meeting = { ...meeting, attendees: [{ ...meeting.attendees[0], lastNoteStatus: status }] }
      const v = render({ name: 'attendee', meeting: m, index: 0 })
      expect(unsafe(v.body)).toEqual([])
      if (status === 'approved') expect(v.body).toContain('ships in March ●')
      if (status === 'edited') expect(v.body).toContain('ships in March (edited)')
      if (status === 'pending') expect(v.body).toContain('ships in March ○')
    }
  })

  it('the page layout passes the SDK validator', () => {
    const textObject = Object.values(CONTAINERS).map((c) => new TextContainerProperty({ ...c, content: 'x' }))
    const page = new CreateStartUpPageContainer({ containerTotalNum: textObject.length, textObject })
    const res = validateEvenHubPageContainer(page)
    expect(res).toEqual({ valid: true })
    expect(textObject.filter((t) => t.isEventCapture === 1)).toHaveLength(1)
    for (const c of Object.values(CONTAINERS)) {
      expect(c.xPosition + c.width).toBeLessThanOrEqual(576)
      expect(c.yPosition + c.height).toBeLessThanOrEqual(288)
      expect(c.containerName.length).toBeLessThanOrEqual(16)
    }
  })
})

describe('wearer-only capture', () => {
  const frame = (n: number) => new Uint8Array(3200).fill(n)
  it('drops other people\'s frames and, once the host classifies, unknown frames too', () => {
    const c = new Capture()
    c.push(frame(1), 'self')
    c.push(frame(2), 'other')
    c.push(frame(3), 'unknown')
    c.push(frame(4), 'self')
    const { pcm, stats } = c.finish()
    expect(stats).toEqual({ kept: 2, droppedOther: 1, droppedUnknown: 1, classified: true })
    expect(pcm.length).toBe(6400)
    expect([pcm[0], pcm[3200]]).toEqual([1, 4])
  })

  it('keeps unknown frames when the host never classifies (simulator / older Even app)', () => {
    const c = new Capture()
    c.push(frame(5), undefined)
    c.push(frame(6), 'unknown')
    expect(c.finish().stats).toEqual({ kept: 2, droppedOther: 0, droppedUnknown: 0, classified: false })
  })

  it('caps a capture at 15 seconds and copies frames', () => {
    const c = new Capture()
    const buf = frame(7)
    for (let i = 0; i < 400; i++) c.push(buf, 'self')
    buf.fill(0)
    const { pcm } = c.finish()
    expect(pcm.length).toBe(16000 * 2 * 15)
    expect(pcm[0]).toBe(7)
  })
})

describe('text helpers', () => {
  it('block() keeps line breaks; line() collapses them', async () => {
    const { block, line } = await import('../src/core/text')
    expect(block(['Send this:', '', '/pair ABC234'])).toBe('Send this:\n\n/pair ABC234')
    expect(line('a\nb   c')).toBe('a b c')
    expect(render({ name: 'pairing', code: 'ABC234' }).body).toBe('Send this to @RecallNextMovebot on Telegram:\n\n/pair ABC234')
  })
})

describe('lens animation', () => {
  it('listening keeps the mic level; processing advances its frame; undo tracks its total', () => {
    const listening = { name: 'listening', mode: 'note', captureId: 'c1', seconds: 2 } as const
    expect(run(listening, [{ type: 'level', value: 0.42 }]).s).toMatchObject({ name: 'listening', level: 0.42 })
    expect(run(listening, [{ type: 'level', value: 7 }]).s).toMatchObject({ level: 1 })
    const p = run({ name: 'processing' }, [{ type: 'anim' }, { type: 'anim' }])
    expect(p.s).toMatchObject({ name: 'processing', frame: 2 })
    const u = run({ name: 'processing' }, [{ type: 'confirmed', actionId: 'a', text: 'Moved', undoSeconds: 5 }, { type: 'tick' }])
    expect(u.s).toMatchObject({ name: 'undo', secondsLeft: 4, totalSeconds: 5 })
  })
})
