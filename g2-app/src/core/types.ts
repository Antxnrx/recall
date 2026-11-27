// Shapes returned by the Recall backend (see backend/src/app.ts).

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

export interface Meeting {
  event: { id: string; title: string; start: string; end: string; location?: string; organizerSelf: boolean }
  minutesUntil: number
  attendees: AttendeeCard[]
}

export interface LateOption {
  id: string
  kind: 'push' | 'late_note'
  minutes: number
  label: string
  conflictWith?: string
}

export type VoiceResult =
  | { kind: 'confirm'; actionId: string; confirmText: string; transcript?: string }
  | { kind: 'note'; noteId: string; personName?: string; lines: string[]; dropped: number }
  | { kind: 'clarify'; message: string }
  | { kind: 'empty'; message: string }
  | { kind: 'declined'; byName: string }

export interface Decline {
  byName: string
  at: string
}

/** A Same Card as the lens shows it (backend: SameCards.lensView). */
export interface LensSameCard {
  cardId: string
  title: string
  lines: string[]
  status: 'open' | 'waiting' | 'locked'
  footer: string
  linked: boolean
}
