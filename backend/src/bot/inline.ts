import type { Bot } from 'grammy'
import type { InlineQueryResult } from 'grammy/types'
import type { Deps } from '../deps.js'
import type { SameCard, User } from '../store/types.js'
import { firstName } from '../services/text.js'
import { ensureTelegramUser } from '../services/users.js'

const MAX_CARDS = 10

const due = (iso: string | undefined, tz: string) =>
  iso ? ` (${new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz })})` : ''

/** The text a shared Same Card shows in the chat. Side "a" is always the sharer. */
export function sameCardMessage(card: SameCard, me: User, otherName: string): string {
  const list = (owner: 'a' | 'b') => {
    const items = card.items.filter((i) => i.owner === owner)
    return items.length ? items.map((i) => `• ${i.what}${due(i.dueAt, me.tz)}`).join('\n') : '• nothing'
  }
  const lock = card.status === 'locked' ? 'Locked by both of you.' : `${otherName}, tap below and lock it if that’s what you agreed.`
  return `🤝 Same Card: ${firstName(me.displayName)} and ${otherName}\n\n${firstName(me.displayName)} will\n${list('a')}\n\n${otherName} will\n${list('b')}\n\n${lock}`
}

/**
 * Inline mode: type @bot in any chat to share your Recall card (connect link + live mic status)
 * or a Same Card you made (agreed next steps, with the signed link the other person locks from).
 * Needs inline mode switched on for the bot in @BotFather (/setinline).
 */
export function registerInline(bot: Bot, d: Deps) {
  bot.on('inline_query', async (ctx) => {
    const { user } = await ensureTelegramUser(d.store, ctx.from)
    const q = ctx.inlineQuery.query.trim().toLowerCase()
    const name = firstName(user.displayName)
    const statusUrl = `${d.cfg.publicBaseUrl}/s/${user.statusToken}`
    const results: InlineQueryResult[] = []

    if (!q || ['card', 'my card', 'connect', 'qr', 'me'].some((k) => k.startsWith(q) || q.startsWith(k))) {
      results.push({
        type: 'article',
        id: 'card',
        title: 'Share my Recall card',
        description: `Connect with ${name}: any note ${name} saves about you comes to you first`,
        input_message_content: {
          message_text: `👓 ${user.displayName} uses Recall on Even G2 glasses.\n\nConnect, and any note ${name} saves about you comes to you first: approve it, correct it, or delete it for good.\n\nNo camera. You can always check whether the mic is on.`,
          link_preview_options: { is_disabled: true },
        },
        reply_markup: { inline_keyboard: [[{ text: `🤝 Connect with ${name}`, url: d.connect.link(user) }], [{ text: '● Is the mic on?', url: statusUrl }]] },
      })
    }

    const cards = (await d.store.listSameCards(user.id)).filter((c) => c.userA === user.id)
    for (const card of cards) {
      if (results.length > MAX_CARDS) break
      const person = await d.store.getPerson(card.personId)
      const other = firstName(person?.displayName ?? 'them')
      if (q && !other.toLowerCase().includes(q) && !'same card'.startsWith(q) && !q.startsWith('same')) continue
      results.push({
        type: 'article',
        id: `sc:${card.id}`,
        title: `Same Card with ${person?.displayName ?? 'them'}`,
        description: `${card.items.length} next step${card.items.length === 1 ? '' : 's'} · ${card.status === 'locked' ? 'locked' : 'waiting for their lock'}`,
        input_message_content: { message_text: sameCardMessage(card, user, other), link_preview_options: { is_disabled: true } },
        reply_markup: { inline_keyboard: [[{ text: card.status === 'locked' ? 'Open the card' : '🔒 Open and lock', url: d.sameCards.counterpartLink(card) }]] },
      })
    }

    await ctx.answerInlineQuery(results, { cache_time: 0, is_personal: true, button: { text: 'Open Recall', start_parameter: 'inline' } })
  })
}
