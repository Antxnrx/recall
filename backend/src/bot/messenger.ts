import { Api, InlineKeyboard } from 'grammy'
import type { Button, Messenger, OutMessage } from '../services/messenger.js'

const isHttps = (u: string) => /^https:\/\//i.test(u)

/** Telegram only accepts https URLs in buttons; drop the rest (local dev) instead of failing the send. */
export function keyboard(buttons: Button[][] | undefined): InlineKeyboard | undefined {
  if (!buttons?.length) return undefined
  const kb = new InlineKeyboard()
  let any = false
  for (const row of buttons) {
    let rowHas = false
    for (const b of row) {
      if ('callback' in b) kb.text(b.text, b.callback)
      else if ('url' in b) {
        if (!isHttps(b.url)) continue
        kb.url(b.text, b.url)
      } else {
        if (!isHttps(b.webApp)) continue
        kb.webApp(b.text, b.webApp)
      }
      rowHas = any = true
    }
    if (rowHas) kb.row()
  }
  return any ? kb : undefined
}

export class GrammyMessenger implements Messenger {
  constructor(private api: Api) {}
  async send(telegramId: number, msg: OutMessage) {
    try {
      await this.api.sendMessage(telegramId, msg.text, { reply_markup: keyboard(msg.buttons), link_preview_options: { is_disabled: true } })
      return true
    } catch (err) {
      console.warn('[telegram] send failed', telegramId, (err as Error).message)
      return false
    }
  }
}
