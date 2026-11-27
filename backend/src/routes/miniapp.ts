import type { Context, Hono } from 'hono'
import type { Deps } from '../deps.js'
import { seedDemo } from '../services/demoSeed.js'
import { verifyChain } from '../services/ledger.js'
import { verifyInitData } from '../services/telegramAuth.js'
import { ensureTelegramUser, type TelegramIdentity } from '../services/users.js'
import type { SameCard, User } from '../store/types.js'

type Env = { Variables: { user: User } }

/**
 * Mini App API (/api/app/*). Every request carries Telegram's signed initData
 * in `x-telegram-init-data`; we verify it with the bot token. In DEMO_MODE,
 * "demo:<telegramId>" is also accepted so the app runs in a plain browser.
 */
export function mountMiniApp(app: Hono<Env>, d: Deps) {
  const auth = async (c: Context<Env>, next: () => Promise<void>) => {
    const raw = c.req.header('x-telegram-init-data') ?? ''
    let tg: TelegramIdentity | null = null
    if (d.cfg.demoMode && /^demo:\d+$/.test(raw)) {
      const id = Number(raw.slice(5))
      tg = { id, first_name: id === 1 ? 'Megh' : id === 2 ? 'Sarah' : `Guest${id}`, last_name: id === 2 ? 'K' : undefined, username: id === 1 ? 'megh_demo' : id === 2 ? 'sarah_layerzero' : undefined }
    } else if (d.cfg.telegram.botToken) {
      tg = verifyInitData(raw, d.cfg.telegram.botToken)
    }
    if (!tg) return c.json({ error: 'open Recall from Telegram' }, 401)
    let { user } = await ensureTelegramUser(d.store, tg, { tz: d.cfg.demoMode ? process.env.DEMO_TZ || 'Asia/Dubai' : undefined })
    if (d.cfg.demoMode) {
      await seedDemo(d, user)
      user = (await d.store.getUser(user.id)) ?? user
    }
    c.set('user', user)
    await next()
  }
  app.use('/api/app/*', auth)

  const cardView = async (card: SameCard, viewer: User) => {
    const side = card.userA === viewer.id ? 'a' : 'b'
    const other = side === 'a' ? await d.store.getPerson(card.personId) : await d.store.getUser(card.userA)
    const otherName = other?.displayName ?? ''
    const mine = card.items.filter((i) => i.owner === side).map((i) => ({ what: i.what, due_at: i.dueAt }))
    const theirs = card.items.filter((i) => i.owner !== side).map((i) => ({ what: i.what, due_at: i.dueAt }))
    return {
      id: card.id,
      status: card.status,
      side,
      other_name: otherName,
      you_owe: mine,
      they_owe: theirs,
      locked_by_you: Boolean(side === 'a' ? card.lockedAAt : card.lockedBAt),
      locked_by_them: Boolean(side === 'a' ? card.lockedBAt : card.lockedAAt),
      follow_up: card.followUps?.[side],
      // Side A can send the other person a web link when they aren't on Recall.
      link: side === 'a' && !card.userB && card.status !== 'locked' ? d.sameCards.counterpartLink(card) : undefined,
      created_at: card.createdAt,
    }
  }
  const visibleCard = async (id: string, viewer: User) => {
    const card = await d.sameCards.get(id)
    if (card.userA !== viewer.id && card.userB !== viewer.id) return null
    return card
  }

  app.get('/api/app/me', async (c) => {
    const u = c.get('user')
    const ledger = await d.ledger.list(u.id)
    return c.json({
      id: u.id,
      name: u.displayName,
      username: u.telegramUsername,
      tz: u.tz,
      google_connected: d.cfg.demoMode || Boolean(u.googleTokensEnc),
      google_email: u.googleEmail,
      google_connect_url: d.google.configured && !u.googleTokensEnc ? d.google.connectUrl(u.id) : undefined,
      status_url: `${d.cfg.publicBaseUrl}/s/${u.statusToken}`,
      connect_url: d.connect.link(u),
      bot_username: d.cfg.telegram.botUsername,
      ledger: { entries: ledger.length, ...verifyChain(ledger) },
      demo: d.cfg.demoMode,
    })
  })

  app.get('/api/app/folders', async (c) => c.json(await d.vault.folders(c.get('user'))))
  app.patch('/api/app/folders/:id', async (c) => {
    const { name } = await c.req.json<{ name?: string }>()
    const f = await d.vault.renameFolder(c.get('user'), c.req.param('id')!, String(name ?? ''))
    return c.json({ id: f.id, name: f.name })
  })
  app.post('/api/app/folders/merge', async (c) => {
    const { folder_ids, name } = await c.req.json<{ folder_ids?: string[]; name?: string }>()
    return c.json(await d.vault.mergeFolders(c.get('user'), Array.isArray(folder_ids) ? folder_ids.map(String) : [], name))
  })

  app.get('/api/app/people', async (c) => c.json(await d.vault.search(c.get('user'), c.req.query('q') ?? '')))
  app.get('/api/app/people/:id', async (c) => c.json(await d.vault.person(c.get('user'), c.req.param('id')!)))
  app.patch('/api/app/people/:id', async (c) => {
    const { role_badge } = await c.req.json<{ role_badge?: string }>()
    return c.json(await d.vault.setRole(c.get('user'), c.req.param('id')!, String(role_badge ?? '')))
  })
  app.patch('/api/app/commitments/:id', async (c) => {
    const { status } = await c.req.json<{ status?: 'open' | 'done' | 'dropped' }>()
    const cm = await d.vault.setCommitmentStatus(c.get('user'), c.req.param('id')!, status ?? 'done')
    return c.json({ id: cm.id, status: cm.status })
  })

  app.post('/api/app/people/:id/same-card', async (c) => {
    const card = await d.sameCards.create(c.get('user'), c.req.param('id')!)
    return c.json(await cardView(card, c.get('user')))
  })
  app.get('/api/app/same-cards', async (c) => {
    const u = c.get('user')
    return c.json(await Promise.all((await d.store.listSameCards(u.id)).map((card) => cardView(card, u))))
  })
  app.get('/api/app/same-cards/:id', async (c) => {
    const card = await visibleCard(c.req.param('id')!, c.get('user'))
    return card ? c.json(await cardView(card, c.get('user'))) : c.json({ error: 'not found' }, 404)
  })
  app.post('/api/app/same-cards/:id/lock', async (c) => {
    const u = c.get('user')
    const card = await visibleCard(c.req.param('id')!, u)
    if (!card) return c.json({ error: 'not found' }, 404)
    const locked = await d.sameCards.lock(card.id, card.userA === u.id ? 'a' : 'b', { userId: u.id })
    return c.json(await cardView(locked, u))
  })

  app.get('/api/app/receipts/:id', async (c) => c.json(await d.receipts.view(c.get('user'), c.req.param('id')!)))
  app.post('/api/app/receipts/:id/approve', async (c) => {
    await d.receipts.approve(c.get('user'), c.req.param('id')!)
    return c.json(await d.receipts.view(c.get('user'), c.req.param('id')!))
  })
  app.post('/api/app/receipts/:id/edit', async (c) => {
    const { content } = await c.req.json<{ content?: string }>()
    await d.receipts.edit(c.get('user'), c.req.param('id')!, String(content ?? ''))
    return c.json(await d.receipts.view(c.get('user'), c.req.param('id')!))
  })
  app.post('/api/app/receipts/:id/delete', async (c) => {
    await d.receipts.remove(c.get('user'), c.req.param('id')!)
    return c.json(await d.receipts.view(c.get('user'), c.req.param('id')!))
  })

  app.get('/api/app/remembers-me', async (c) => c.json(await d.vault.remembersMe(c.get('user'))))
  app.post('/api/app/remembers-me/:personId/forget', async (c) => {
    const me = c.get('user')
    const r = await d.vault.forgetMe(me, c.req.param('personId')!)
    if (r.ownerTelegramId) await d.messenger.send(r.ownerTelegramId, { text: `🗑 ${me.displayName} asked Recall to forget them. ${r.removed} note${r.removed === 1 ? '' : 's'} about them ${r.removed === 1 ? 'was' : 'were'} deleted.` })
    return c.json({ removed: r.removed })
  })

  app.get('/api/app/ledger', async (c) => {
    const entries = await d.ledger.list(c.get('user').id)
    return c.json({ entries: entries.map(({ seq, ts, type, data, hash }) => ({ seq, ts, type, data, hash })), ...verifyChain(entries) })
  })
}
