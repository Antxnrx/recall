// Pure screen state machine for the glasses. No SDK, no network: every side
// effect is returned as an Effect for the adapter (main.ts) to run. This keeps
// the whole interaction testable in Node.

import type { Decline, LateOption, LensSameCard, Meeting, VoiceResult } from './types'

export type Gesture = 'click' | 'doubleClick' | 'swipeUp' | 'swipeDown' | 'longPress' | 'longPressRelease'

export type State =
  | { name: 'booting' }
  | { name: 'pairing'; code: string }
  | { name: 'idle' }
  | { name: 'next'; meeting: Meeting }
  | { name: 'attendee'; meeting: Meeting; index: number }
  | { name: 'late'; meeting: Meeting; options: LateOption[]; cursor: number }
  | { name: 'confirm'; meeting?: Meeting; actionId: string; text: string }
  | { name: 'undo'; meeting?: Meeting; actionId: string; text: string; secondsLeft: number; totalSeconds?: number }
  | { name: 'listening'; meeting?: Meeting; mode: 'note' | 'command'; captureId: string; personId?: string; seconds: number; level?: number }
  | { name: 'processing'; meeting?: Meeting; index?: number; frame?: number }
  | { name: 'sameCard'; meeting: Meeting; index: number; card: LensSameCard }
  | { name: 'note'; meeting?: Meeting; noteId: string; lines: string[] }
  | { name: 'message'; meeting?: Meeting; text: string; secondsLeft: number }

export type Effect =
  | { type: 'startPairing' }
  | { type: 'pollPairing' }
  | { type: 'loadNext' }
  | { type: 'loadOptions'; eventId: string }
  | { type: 'stage'; eventId: string; optionId: string }
  | { type: 'confirm'; actionId: string }
  | { type: 'undo'; actionId: string }
  | { type: 'micStart'; captureId: string }
  | { type: 'micStop'; send: boolean; mode: 'note' | 'command'; captureId: string; eventId?: string; personId?: string }
  | { type: 'capture'; state: 'listening' | 'off'; captureId: string }
  | { type: 'saveNote'; noteId: string }
  | { type: 'discardNote'; noteId: string }
  | { type: 'openSameCard'; personId: string; eventId: string }
  | { type: 'lockSameCard'; cardId: string }
  | { type: 'exit' }

export type Event =
  | { type: 'gesture'; gesture: Gesture }
  | { type: 'tick' }
  /** Mic loudness 0..1 while listening (drives the level meter). */
  | { type: 'level'; value: number }
  /** Animation frame while waiting on the server. */
  | { type: 'anim' }
  | { type: 'refresh' }
  | { type: 'foreground' }
  | { type: 'pairingStarted'; code: string }
  | { type: 'paired' }
  | { type: 'nextLoaded'; meeting: Meeting | null; declines?: Decline[] }
  | { type: 'optionsLoaded'; options: LateOption[] }
  | { type: 'staged'; actionId: string; text: string }
  | { type: 'confirmed'; actionId: string; text: string; undoSeconds: number }
  | { type: 'undone'; text: string }
  | { type: 'voiceResult'; result: VoiceResult }
  | { type: 'noteSaved'; text: string }
  | { type: 'noteDiscarded' }
  | { type: 'declined'; byName: string }
  | { type: 'sameCardLoaded'; card: LensSameCard }
  | { type: 'error'; message: string }

export const MAX_LISTEN_SECONDS = 15
const MESSAGE_SECONDS = 3

type Out = { state: State; effects: Effect[] }
const stay = (state: State): Out => ({ state, effects: [] })

let captureSeq = 0
export const newCaptureId = () => `c${Date.now().toString(36)}${(captureSeq++).toString(36)}`

function home(meeting: Meeting | undefined | null): State {
  return meeting ? { name: 'next', meeting } : { name: 'idle' }
}

function meetingOf(s: State): Meeting | undefined {
  return 'meeting' in s ? s.meeting : undefined
}

function message(s: State, text: string): State {
  return { name: 'message', meeting: meetingOf(s), text, secondsLeft: MESSAGE_SECONDS }
}

function startListening(s: State, mode: 'note' | 'command', personId?: string): Out {
  const captureId = newCaptureId()
  return {
    state: { name: 'listening', meeting: meetingOf(s), mode, captureId, personId, seconds: 0 },
    effects: [{ type: 'capture', state: 'listening', captureId }, { type: 'micStart', captureId }],
  }
}

function stopListening(s: Extract<State, { name: 'listening' }>, send: boolean): Out {
  const stop: Effect = { type: 'micStop', send, mode: s.mode, captureId: s.captureId, eventId: s.meeting?.event.id, personId: s.personId }
  if (!send) return { state: message(s, 'Cancelled · nothing kept'), effects: [stop, { type: 'capture', state: 'off', captureId: s.captureId }] }
  return { state: { name: 'processing', meeting: s.meeting }, effects: [stop] }
}

export function reduce(s: State, e: Event): Out {
  // ---- events that apply everywhere
  if (e.type === 'error') {
    if (s.name === 'listening') return { state: message(s, e.message), effects: [{ type: 'micStop', send: false, mode: s.mode, captureId: s.captureId }, { type: 'capture', state: 'off', captureId: s.captureId }] }
    return stay(message(s, e.message))
  }
  if (e.type === 'declined') {
    // Someone nearby asked not to be noted: stop any capture, drop any proposed note.
    const text = `${e.byName} asked: no notes`
    if (s.name === 'listening') return { state: message(s, `${text} · discarded`), effects: [{ type: 'micStop', send: false, mode: s.mode, captureId: s.captureId }, { type: 'capture', state: 'off', captureId: s.captureId }] }
    if (s.name === 'note') return { state: message(s, `${text} · discarded`), effects: [{ type: 'discardNote', noteId: s.noteId }] }
    return stay(message(s, text))
  }
  if (e.type === 'nextLoaded' && e.declines?.length) {
    const last = e.declines[e.declines.length - 1]
    return reduce({ ...home(e.meeting) }, { type: 'declined', byName: last.byName })
  }
  if (e.type === 'foreground') {
    // Streams stop when the WebView is suspended: abandon any capture and refresh.
    if (s.name === 'listening') return { state: message(s, 'Paused · nothing kept'), effects: [{ type: 'micStop', send: false, mode: s.mode, captureId: s.captureId }, { type: 'capture', state: 'off', captureId: s.captureId }] }
    if (s.name === 'pairing') return { state: s, effects: [{ type: 'pollPairing' }] }
    return { state: s, effects: [{ type: 'loadNext' }] }
  }

  switch (s.name) {
    case 'booting':
      if (e.type === 'pairingStarted') return stay({ name: 'pairing', code: e.code })
      if (e.type === 'paired') return { state: s, effects: [{ type: 'loadNext' }] }
      if (e.type === 'nextLoaded') return stay(home(e.meeting))
      return stay(s)

    case 'pairing':
      if (e.type === 'pairingStarted') return stay({ name: 'pairing', code: e.code })
      if (e.type === 'paired') return { state: s, effects: [{ type: 'loadNext' }] }
      if (e.type === 'nextLoaded') return stay(home(e.meeting))
      if (e.type === 'refresh') return { state: s, effects: [{ type: 'pollPairing' }] }
      if (e.type === 'gesture' && e.gesture === 'doubleClick') return { state: s, effects: [{ type: 'exit' }] }
      return stay(s)

    case 'idle':
    case 'next': {
      const meeting = s.name === 'next' ? s.meeting : undefined
      if (e.type === 'nextLoaded') return stay(home(e.meeting))
      if (e.type === 'refresh') return { state: s, effects: [{ type: 'loadNext' }] }
      if (e.type !== 'gesture') return stay(s)
      if (e.gesture === 'doubleClick') return { state: s, effects: [{ type: 'exit' }] }
      if (e.gesture === 'longPress') return startListening(s, 'note')
      if (!meeting) return e.gesture === 'click' ? { state: s, effects: [{ type: 'loadNext' }] } : stay(s)
      if (e.gesture === 'click') return { state: { name: 'processing', meeting }, effects: [{ type: 'loadOptions', eventId: meeting.event.id }] }
      if (e.gesture === 'swipeDown' && meeting.attendees.length) return stay({ name: 'attendee', meeting, index: 0 })
      return stay(s)
    }

    case 'attendee':
      if (e.type === 'gesture') {
        if (e.gesture === 'swipeDown') return stay({ ...s, index: Math.min(s.index + 1, s.meeting.attendees.length - 1) })
        if (e.gesture === 'swipeUp') return stay(s.index === 0 ? { name: 'next', meeting: s.meeting } : { ...s, index: s.index - 1 })
        if (e.gesture === 'doubleClick') return stay({ name: 'next', meeting: s.meeting })
        if (e.gesture === 'longPress') return startListening(s, 'note', s.meeting.attendees[s.index]?.personId)
        if (e.gesture === 'click') {
          // Same Card: shared next steps with this person, from both sides' promises.
          const a = s.meeting.attendees[s.index]
          if (!a?.personId || a.youOwe.length + a.theyOwe.length === 0) return stay(message(s, 'No promises to share yet'))
          return { state: { name: 'processing', meeting: s.meeting, index: s.index }, effects: [{ type: 'openSameCard', personId: a.personId, eventId: s.meeting.event.id }] }
        }
      }
      if (e.type === 'refresh') return { state: s, effects: [{ type: 'loadNext' }] }
      if (e.type === 'nextLoaded' && e.meeting) return stay({ ...s, meeting: e.meeting, index: Math.min(s.index, Math.max(e.meeting.attendees.length - 1, 0)) })
      return stay(s)

    case 'late':
      if (e.type === 'gesture') {
        if (e.gesture === 'swipeDown') return stay({ ...s, cursor: Math.min(s.cursor + 1, s.options.length - 1) })
        if (e.gesture === 'swipeUp') return stay({ ...s, cursor: Math.max(s.cursor - 1, 0) })
        if (e.gesture === 'doubleClick') return stay({ name: 'next', meeting: s.meeting })
        if (e.gesture === 'click') return { state: { name: 'processing', meeting: s.meeting }, effects: [{ type: 'stage', eventId: s.meeting.event.id, optionId: s.options[s.cursor].id }] }
        if (e.gesture === 'longPress') return startListening(s, 'command')
      }
      return stay(s)

    case 'confirm':
      if (e.type === 'gesture' && e.gesture === 'click') return { state: { name: 'processing', meeting: s.meeting }, effects: [{ type: 'confirm', actionId: s.actionId }] }
      if (e.type === 'gesture' && e.gesture === 'doubleClick') return stay(message(s, 'Cancelled · nothing changed'))
      return stay(s)

    case 'undo':
      if (e.type === 'gesture' && e.gesture === 'click') return { state: { name: 'processing', meeting: s.meeting }, effects: [{ type: 'undo', actionId: s.actionId }] }
      if (e.type === 'tick') {
        if (s.secondsLeft <= 1) return { state: home(s.meeting), effects: [{ type: 'loadNext' }] }
        return stay({ ...s, secondsLeft: s.secondsLeft - 1 })
      }
      return stay(s)

    case 'listening':
      if (e.type === 'gesture' && e.gesture === 'longPressRelease') return stopListening(s, true)
      if (e.type === 'gesture' && e.gesture === 'doubleClick') return stopListening(s, false)
      if (e.type === 'tick') {
        if (s.seconds + 1 >= MAX_LISTEN_SECONDS) return stopListening({ ...s, seconds: s.seconds + 1 }, true)
        return stay({ ...s, seconds: s.seconds + 1 })
      }
      if (e.type === 'level') return stay({ ...s, level: Math.max(0, Math.min(1, e.value)) })
      return stay(s)

    case 'sameCard':
      if (e.type === 'gesture' && e.gesture === 'click' && s.card.status === 'open') return { state: { name: 'processing', meeting: s.meeting, index: s.index }, effects: [{ type: 'lockSameCard', cardId: s.card.cardId }] }
      if (e.type === 'gesture' && e.gesture === 'doubleClick') return stay({ name: 'attendee', meeting: s.meeting, index: s.index })
      // Waiting for the other person: re-open (idempotent) so their lock shows up on the lens.
      if (e.type === 'refresh' && s.card.status === 'waiting') {
        const a = s.meeting.attendees[s.index]
        return a?.personId ? { state: s, effects: [{ type: 'openSameCard', personId: a.personId, eventId: s.meeting.event.id }] } : stay(s)
      }
      if (e.type === 'sameCardLoaded' && e.card.cardId === s.card.cardId) return stay({ ...s, card: e.card })
      return stay(s)

    case 'processing':
      if (e.type === 'sameCardLoaded' && s.meeting) return stay({ name: 'sameCard', meeting: s.meeting, index: s.index ?? 0, card: e.card })
      if (e.type === 'optionsLoaded' && s.meeting) return stay({ name: 'late', meeting: s.meeting, options: e.options, cursor: 0 })
      if (e.type === 'staged') return stay({ name: 'confirm', meeting: s.meeting, actionId: e.actionId, text: e.text })
      if (e.type === 'confirmed') return stay({ name: 'undo', meeting: s.meeting, actionId: e.actionId, text: e.text, secondsLeft: e.undoSeconds, totalSeconds: e.undoSeconds })
      if (e.type === 'anim') return stay({ ...s, frame: (s.frame ?? 0) + 1 })
      if (e.type === 'undone') return stay(message(s, e.text))
      if (e.type === 'noteSaved') return stay(message(s, e.text))
      if (e.type === 'voiceResult') return onVoice(s, e.result)
      return stay(s)

    case 'note':
      if (e.type === 'gesture' && e.gesture === 'click') return { state: { name: 'processing', meeting: s.meeting }, effects: [{ type: 'saveNote', noteId: s.noteId }] }
      if (e.type === 'gesture' && e.gesture === 'doubleClick') return { state: message(s, 'Discarded'), effects: [{ type: 'discardNote', noteId: s.noteId }] }
      return stay(s)

    case 'message':
      if (e.type === 'tick') {
        if (s.secondsLeft <= 1) return { state: home(s.meeting), effects: [{ type: 'loadNext' }] }
        return stay({ ...s, secondsLeft: s.secondsLeft - 1 })
      }
      if (e.type === 'gesture' && (e.gesture === 'click' || e.gesture === 'doubleClick')) return { state: home(s.meeting), effects: [{ type: 'loadNext' }] }
      if (e.type === 'nextLoaded') return stay(s)
      return stay(s)
  }
}

function onVoice(s: State, r: VoiceResult): Out {
  switch (r.kind) {
    case 'confirm':
      return stay({ name: 'confirm', meeting: meetingOf(s), actionId: r.actionId, text: r.confirmText })
    case 'note':
      return stay({ name: 'note', meeting: meetingOf(s), noteId: r.noteId, lines: r.lines })
    case 'declined':
      return stay(message(s, `${r.byName} asked: no notes · discarded`))
    default:
      return stay(message(s, r.message))
  }
}
