import { Bot, type Context } from 'grammy'
import type { BotConfig, Context as BaseContext } from 'grammy'
export type BotInfo = NonNullable<BotConfig<BaseContext>['botInfo']>
import type { Deps } from '../deps.js'
import { CONNECT_PREFIX, ConnectError } from '../services/connect.js'
import type { OutMessage } from '../services/messenger.js'
import { PairingError } from '../services/pairing.js'
import { ReceiptError } from '../services/receipts.js'
import { SameCardError } from '../services/sameCard.js'
import { firstName } from '../services/text.js'
import { ensureTelegramUser } from '../services/users.js'
import { registerInline } from './inline.js'
import { keyboard } from './messenger.js'

const PAIR_CODE = /^[A-HJ-NP-Z2-9]{6}$/

export const BOT_COMMANDS = [
  { command: 'start', description: 'Open Recall' },
  { command: 'pair', description: 'Pair your G2 glasses: /pair CODE' },
  { command: 'qr', description: 'Your QR: connect + live mic status' },
  { command: 'google', description: 'Connect Google Calendar' },
  { command: 'help', description: 'What Recall does' },
]

/**
 * The Recall bot. Everything a person does in Telegram lands here:
 * pairing glasses, QR connect, receipts (approve / delete), Same Card locks,
 * and "done" on promises. Sending (receipts, nudges, follow-ups) goes through
 * deps.messenger so it can be tested without Telegram.
 */
export function createBot(d: Deps, token: string, botInfo?: BotInfo) {
  const bot = new Bot(token, botInfo ? { botInfo } : undefined)
  const app = d.cfg.miniAppUrl
  const reply = (ctx: Context, m: OutMessage) => ctx.reply(m.text, { reply_markup: keyboard(m.buttons), link_preview_options: { is_disabled: true } })
  const me = async (ctx: Context) => (await ensureTelegramUser(d.store, ctx.from!)).user

  bot.catch((err) => console.error('[bot]', err.error))
  // Inline mode (@bot in any chat) has no chat, so it is registered before the private-chat filter.
  registerInline(bot, d)
  // Recall only talks in private chats.
  bot.use(async (ctx, next) => {
    if (ctx.chat && ctx.chat.type !== 'private') return
    await next()
  })

  bot.command('start', async (ctx) => {
    const payload = ctx.match?.trim() ?? ''
    if (payload.startsWith(CONNECT_PREFIX)) {
      try {
        const r = await d.connect.connect(ctx.from!, payload.slice(CONNECT_PREFIX.length))
        const o = firstName(r.owner.displayName)
        await reply(ctx, {
          text: r.alreadyConnected
            ? `You and ${o} are already connected.`
            : `🤝 You’re connected with ${r.owner.displayName}.\n\nIf ${o} saves a note about you, you'll get it here first, and you can approve it, correct it, or delete it for good. You can see everything anyone keeps about you under “Who remembers me”.`,
          buttons: [[{ text: 'Who remembers me', webApp: `${app}#/remembers-me` }]],
        })
      } catch (err) {
        if (err instanceof ConnectError) await ctx.reply(err.code === 'self' ? 'That’s your own QR 🙂 Show it to someone you meet.' : 'That connect link isn’t valid any more. Ask for their QR again.')
        else throw err
      }
      return
    }
    const user = await me(ctx)
    await reply(ctx, {
      text: [
        `Hi ${firstName(user.displayName)} 👋 I'm Recall.`,
        '',
        'On your Even G2 glasses: your next meeting, a one-tap “running late”, and notes you dictate — only your voice is kept.',
        'For the people you meet: they see when your mic is on, can say “please don’t”, and get every note you save about them to approve, edit or delete.',
        '',
        'Pair your glasses: open Recall on the G2 and send me the code, like /pair ABC234',
      ].join('\n'),
      buttons: [[{ text: 'Open Recall', webApp: app }]],
    })
  })

  const pair = async (ctx: Context, raw: string) => {
    const code = raw.trim().toUpperCase().replace(/\s+/g, '')
    if (!code) return void (await ctx.reply('Send the 6-character code from your glasses, like /pair ABC234'))
    try {
      const { user, googleConnectUrl } = await d.pairing.claim(code, ctx.from!)
      const connected = d.cfg.demoMode || Boolean(user.googleTokensEnc)
      await reply(ctx, {
        text: connected ? '👓 Glasses paired. Look at the lens.' : '👓 Glasses paired.\n\nLast step: connect Google Calendar so the lens can show your next meeting and move it for you.',
        buttons: connected ? [[{ text: 'Open Recall', webApp: app }]] : [[{ text: 'Connect Google Calendar', url: googleConnectUrl }]],
      })
    } catch (err) {
      if (err instanceof PairingError) await ctx.reply(err.code === 'expired' ? 'That code expired. Double-tap on the glasses to exit, reopen Recall, and send the new code.' : 'I don’t know that code. Check the lens and try again.')
      else throw err
    }
  }
  bot.command('pair', (ctx) => pair(ctx, ctx.match ?? ''))

  bot.command('google', async (ctx) => {
    const user = await me(ctx)
    if (user.googleTokensEnc) return void (await ctx.reply(`Google Calendar is connected${user.googleEmail ? ` (${user.googleEmail})` : ''}.`))
    if (!d.google.configured) return void (await ctx.reply('Google sign-in is not set up on this server yet.'))
    await reply(ctx, { text: 'Connect Google Calendar (opens in your browser):', buttons: [[{ text: 'Connect Google Calendar', url: d.google.connectUrl(user.id) }]] })
  })

  bot.command('qr', async (ctx) => {
    const user = await me(ctx)
    await reply(ctx, {
      text: `Your Recall QR shows people when your mic is on and lets them connect with you.\n\nLive status: ${d.cfg.publicBaseUrl}/s/${user.statusToken}\nConnect link: ${d.connect.link(user)}`,
      buttons: [[{ text: 'Show my QR', webApp: `${app}#/me` }]],
    })
  })

  bot.command('help', (ctx) =>
    reply(ctx, {
      text: '/pair CODE — pair your G2 glasses\n/google — connect Google Calendar\n/qr — your QR (connect + live mic status)\n\nIn the app: your people by day, notes and promises, Same Cards, and who remembers you.',
      buttons: [[{ text: 'Open Recall', webApp: app }]],
    }),
  )

  // ------------------------------------------------------------ receipts
  bot.callbackQuery(/^rc:(ok|del|del2|keep):(.+)$/, async (ctx) => {
    const [, op, id] = ctx.match as RegExpMatchArray
    const user = await me(ctx)
    try {
      if (op === 'ok') {
        await d.receipts.approve(user, id)
        await ctx.editMessageReplyMarkup({ reply_markup: undefined })
        await ctx.answerCallbackQuery('Approved ✓')
        await ctx.reply('✓ Approved. They can keep that note.')
      } else if (op === 'del') {
        await ctx.editMessageReplyMarkup({ reply_markup: keyboard([[{ text: 'Yes, delete it for good', callback: `rc:del2:${id}` }], [{ text: 'Keep it', callback: `rc:keep:${id}` }]]) })
        await ctx.answerCallbackQuery()
      } else if (op === 'del2') {
        await d.receipts.remove(user, id)
        await ctx.editMessageText('🗑 Deleted. That note and its promises no longer exist anywhere in Recall.')
        await ctx.answerCallbackQuery('Deleted')
      } else {
        await ctx.editMessageReplyMarkup({
          reply_markup: keyboard([[{ text: '✓ Approve', callback: `rc:ok:${id}` }, { text: '✎ Edit', webApp: `${app}#/receipt/${id}` }], [{ text: '🗑 Delete', callback: `rc:del:${id}` }]]),
        })
        await ctx.answerCallbackQuery()
      }
    } catch (err) {
      if (err instanceof ReceiptError) {
        await ctx.answerCallbackQuery(err.code === 'gone' ? 'Already deleted' : 'Not available')
        if (err.code === 'gone') await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined)
      } else throw err
    }
  })

  // ----------------------------------------------------------- same card
  bot.callbackQuery(/^sc:lock:(.+)$/, async (ctx) => {
    const id = (ctx.match as RegExpMatchArray)[1]
    const user = await me(ctx)
    try {
      const card = await d.sameCards.get(id)
      const side = card.userA === user.id ? 'a' : 'b'
      const locked = await d.sameCards.lock(id, side, { userId: user.id })
      await ctx.editMessageReplyMarkup({ reply_markup: undefined })
      await ctx.answerCallbackQuery('Locked 🔒')
      if (locked.status !== 'locked') await ctx.reply('🔒 Locked on your side. Waiting for the other person.')
    } catch (err) {
      if (err instanceof SameCardError) await ctx.answerCallbackQuery('Not available')
      else throw err
    }
  })

  // ------------------------------------------------------------ promises
  bot.callbackQuery(/^cm:done:(.+)$/, async (ctx) => {
    const id = (ctx.match as RegExpMatchArray)[1]
    const user = await me(ctx)
    try {
      const c = await d.vault.setCommitmentStatus(user, id, 'done')
      await ctx.editMessageText(`✓ Done: ${c.what}`)
      await ctx.answerCallbackQuery('Marked done')
    } catch {
      await ctx.answerCallbackQuery('Not available')
    }
  })

  // A bare pairing code also works.
  bot.on('message:text', async (ctx) => {
    const t = ctx.message.text.trim().toUpperCase()
    if (PAIR_CODE.test(t)) return pair(ctx, t)
    await reply(ctx, { text: 'Send /pair CODE to pair your glasses, or open Recall.', buttons: [[{ text: 'Open Recall', webApp: app }]] })
  })

  return bot
}
