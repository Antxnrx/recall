import type { Deps } from '../deps.js'
import { shareUrl } from '../services/messenger.js'
import { firstName } from '../services/text.js'
import { formatDay } from '../services/timeparse.js'

/**
 * Turns backend events into Telegram messages. Receipts are sent inline by
 * Notes (so the lens can say "Sarah gets a receipt"); everything else is here.
 */
export function wireNotifications(d: Deps) {
  const app = d.cfg.miniAppUrl
  const tgOf = async (userId?: string) => (userId ? (await d.store.getUser(userId)) : undefined)
  const safe = <T>(fn: (e: T) => Promise<unknown>) => (e: T) => void fn(e).catch((err) => console.warn('[notify]', (err as Error).message))

  const offs = [
    d.bus.on(
      'google.connected',
      safe(async ({ userId, email }) => {
        const u = await tgOf(userId)
        if (u?.telegramId) await d.messenger.send(u.telegramId, { text: `✓ Google Calendar connected${email ? ` (${email})` : ''}. Your lens will show your next meeting.` })
      }),
    ),
    d.bus.on(
      'connect.made',
      safe(async ({ ownerId, scannerId }) => {
        const [owner, scanner] = await Promise.all([tgOf(ownerId), tgOf(scannerId)])
        if (owner?.telegramId && scanner)
          await d.messenger.send(owner.telegramId, {
            text: `🤝 ${scanner.displayName} connected with you. Notes you save about ${firstName(scanner.displayName)} now go to them as receipts.`,
            buttons: [[{ text: 'Open Recall', webApp: app }]],
          })
      }),
    ),
    d.bus.on(
      'glass.declined',
      safe(async ({ userId, byName }) => {
        const u = await tgOf(userId)
        if (u?.telegramId) await d.messenger.send(u.telegramId, { text: `✋ ${byName} asked not to be noted. Nothing from that moment was saved, and notes are paused for 2 minutes.` })
      }),
    ),
    d.bus.on(
      'samecard.proposed',
      safe(async ({ cardId, userA, userB }) => {
        const [a, b] = await Promise.all([tgOf(userA), tgOf(userB)])
        if (!a || !b?.telegramId) return
        const card = await d.sameCards.get(cardId)
        const fa = firstName(a.displayName)
        const lines = [`🤝 ${a.displayName} proposed shared next steps:`]
        for (const i of card.items.filter((x) => x.owner === 'b')) lines.push(`• You: ${i.what}${i.dueAt ? ` (${formatDay(i.dueAt, b.tz)})` : ''}`)
        for (const i of card.items.filter((x) => x.owner === 'a')) lines.push(`• ${fa}: ${i.what}${i.dueAt ? ` (${formatDay(i.dueAt, b.tz)})` : ''}`)
        lines.push('', 'Lock it if that’s what you agreed. When you both lock, you each get a follow-up to send.')
        await d.messenger.send(b.telegramId, { text: lines.join('\n'), buttons: [[{ text: '🔒 Lock', callback: `sc:lock:${cardId}` }, { text: 'Open', webApp: `${app}#/same-card/${cardId}` }]] })
      }),
    ),
    d.bus.on(
      'samecard.locked',
      safe(async ({ userA, userB, personId, followUps }) => {
        const [a, b, person] = await Promise.all([tgOf(userA), tgOf(userB), d.store.getPerson(personId)])
        const send = async (to: number | undefined, other: string, text: string) => {
          if (!to) return
          await d.messenger.send(to, { text: `🔒 Same Card locked with ${other}. Your follow-up, ready to send as you:\n\n${text}`, buttons: [[{ text: 'Share', url: shareUrl(text, d.cfg.publicBaseUrl) }]] })
        }
        await send(a?.telegramId, person?.displayName ?? 'them', followUps.a)
        if (b) await send(b.telegramId, a?.displayName ?? 'them', followUps.b)
      }),
    ),
  ]
  return () => offs.forEach((off) => off())
}
