// How Recall talks to people on Telegram. The bot implements this with grammY;
// tests and keyless demo mode use FakeMessenger (an inspectable outbox).

export type Button =
  | { text: string; callback: string }
  | { text: string; url: string }
  | { text: string; webApp: string }

export interface OutMessage {
  text: string
  buttons?: Button[][]
}

export interface Messenger {
  /** Send a direct message. Never throws: delivery failures are logged and reported as false. */
  send(telegramId: number, msg: OutMessage): Promise<boolean>
}

export interface SentMessage extends OutMessage {
  to: number
  at: string
}

export class FakeMessenger implements Messenger {
  outbox: SentMessage[] = []
  async send(telegramId: number, msg: OutMessage) {
    this.outbox.push({ to: telegramId, at: new Date().toISOString(), ...msg })
    if (this.outbox.length > 500) this.outbox.shift()
    return true
  }
  to(telegramId: number) {
    return this.outbox.filter((m) => m.to === telegramId)
  }
  last(telegramId?: number) {
    const list = telegramId === undefined ? this.outbox : this.to(telegramId)
    return list[list.length - 1]
  }
}

/** t.me share link: the user sends the text themselves, as themselves. */
export function shareUrl(text: string, url: string) {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
}
