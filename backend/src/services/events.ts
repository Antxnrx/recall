import { EventEmitter } from 'node:events'

/**
 * Integration points for the Telegram workstream (bot + Mini App).
 * The G2 workstream emits these; the bot subscribes and delivers messages.
 */
export interface RecallEvents {
  /** A device was paired to a Telegram user. Bot: reply with the Google connect button. */
  'pairing.claimed': { userId: string; telegramId: number; googleConnectUrl: string }
  /** Google Calendar connected. Bot: confirm to the user. */
  'google.connected': { userId: string; email?: string }
  /** A note about a person was saved. Bot: send an Ask-to-Remember receipt if the person is linked. */
  'note.saved': { userId: string; personId: string; memoryId: string; content: string; commitments: { who: 'me' | 'them'; what: string; dueAt?: string }[] }
  /** Someone near the wearer asked not to be noted. Bot: optional confirmation to the wearer. */
  'glass.declined': { userId: string; byName: string; captureId?: string }
  /** Both sides locked a Same Card. Bot: deliver each follow-up draft with a Share button. */
  'samecard.locked': { cardId: string; userA: string; userB?: string; personId: string; followUps: { a: string; b: string } }
  /** Someone scanned a user's QR and tapped Start: both now have each other's card. */
  'connect.made': { ownerId: string; scannerId: string }
  /** A Same Card was proposed. Bot: if the other side is a Recall user, ask them to lock it. */
  'samecard.proposed': { cardId: string; userA: string; userB?: string; personId: string }
  /** A late note was sent to an organiser. */
  'late.sent': { userId: string; eventId: string; to: string }
}

export class RecallBus {
  private ee = new EventEmitter()
  emit<K extends keyof RecallEvents>(name: K, payload: RecallEvents[K]) {
    this.ee.emit(name, payload)
  }
  on<K extends keyof RecallEvents>(name: K, fn: (payload: RecallEvents[K]) => void) {
    this.ee.on(name, fn)
    return () => this.ee.off(name, fn)
  }
}
