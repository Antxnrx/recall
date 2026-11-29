import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { webhookCallback, type Bot } from 'grammy'
import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { streamSSE } from 'hono/streaming'
import type { Deps } from './deps.js'
import { glassStatusPage, privacyPage, sameCardPage, simplePage } from './routes/pages.js'
import { LateError } from './services/meetings.js'
import { NoteError } from './services/notes.js'
import { PairingError } from './services/pairing.js'
import { SameCardError } from './services/sameCard.js'
import { GoogleNotConnectedError } from './services/googleAuth.js'
import { verifyChain } from './services/ledger.js'
import { mountMiniApp } from './routes/miniapp.js'
import { ConnectError } from './services/connect.js'
import { seedDemo } from './services/demoSeed.js'
import { FakeMessenger } from './services/messenger.js'
import { ReceiptError } from './services/receipts.js'
import { VaultError } from './services/vault.js'
import { verifySignedId } from './services/crypto.js'
import type { User } from './store/types.js'

type Env = { Variables: { user: User } }

const MAX_AUDIO_BYTES = 2 * 1024 * 1024 // ~65 s of 16 kHz s16le mono

/** Fixed-window limiter, per client IP + route group. Fine for a single instance. */
function rateLimit(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>()
  return async (c: Context, next: () => Promise<void>) => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'local'
    const k = `${ip}:${c.req.routePath}`
    const now = Date.now()
    const h = hits.get(k)
    if (!h || h.reset < now) hits.set(k, { n: 1, reset: now + windowMs })
    else if (++h.n > limit) return c.json({ error: 'too many requests' }, 429)
    if (hits.size > 10_000) for (const [key, v] of hits) if (v.reset < now) hits.delete(key)
    await next()
  }
}

/** Proper nouns from the meeting (title, place, people) to help speech-to-text spell them. */
async function vocabularyFor(d: Deps, u: User, eventId?: string): Promise<string | undefined> {
  if (!eventId || d.cfg.demoMode) return undefined
  const ev = await d.calendar.getEvent(u.id, eventId).catch(() => undefined)
  if (!ev) return undefined
  const words = [ev.title, ev.location, ...ev.attendees.filter((a) => !a.self).map((a) => a.name || a.email.split('@')[0])].filter(Boolean)
  return words.length ? words.join(', ') : undefined
}

export function createApp(d: Deps, opts: { bot?: Bot } = {}) {
  const app = new Hono<Env>()
  if (process.env.NODE_ENV !== 'test') app.use('*', logger())
  app.use('/api/*', cors({ origin: d.cfg.corsOrigins.includes('*') ? '*' : d.cfg.corsOrigins, allowHeaders: ['Authorization', 'Content-Type', 'X-Demo-Transcript', 'X-Telegram-Init-Data'], allowMethods: ['GET', 'POST', 'PATCH', 'OPTIONS'] }))
  app.use('/s/*', cors({ origin: '*' }))

  app.onError((err, c) => {
    if (err instanceof LateError) return c.json({ error: err.message, code: err.code }, err.code === 'not_found' ? 404 : err.code === 'invalid' ? 400 : 409)
    if (err instanceof NoteError) return c.json({ error: err.message, code: err.code }, err.code === 'not_found' ? 404 : err.code === 'declined' ? 409 : 422)
    if (err instanceof PairingError) return c.json({ error: err.message, code: err.code }, err.code === 'unauthorized' ? 401 : 400)
    if (err instanceof SameCardError) return c.json({ error: err.message, code: err.code }, err.code === 'not_found' ? 404 : err.code === 'forbidden' ? 403 : 422)
    if (err instanceof GoogleNotConnectedError) return c.json({ error: err.message, code: 'google_not_connected' }, 409)
    if (err instanceof VaultError) return c.json({ error: err.message, code: err.code }, err.code === 'not_found' ? 404 : err.code === 'forbidden' ? 403 : 400)
    if (err instanceof ReceiptError) return c.json({ error: err.message, code: err.code }, err.code === 'not_found' ? 404 : err.code === 'forbidden' ? 403 : err.code === 'gone' ? 410 : 400)
    if (err instanceof ConnectError) return c.json({ error: err.message, code: err.code }, 400)
    if (err instanceof SyntaxError) return c.json({ error: 'invalid JSON body' }, 400)
    console.error('[api] unhandled', err)
    return c.json({ error: 'internal error' }, 500)
  })

  // ------------------------------------------------------------------ auth
  const device = async (c: Context<Env>, next: () => Promise<void>) => {
    const token = c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
    const dev = await d.pairing.deviceFromToken(token)
    if (!dev?.userId) return c.json({ error: 'device not paired' }, 401)
    const user = await d.store.getUser(dev.userId)
    if (!user) return c.json({ error: 'device not paired' }, 401)
    c.set('user', user)
    await next()
  }
  const internal = async (c: Context<Env>, next: () => Promise<void>) => {
    if (c.req.header('x-internal-secret') !== d.cfg.internalSecret) return c.json({ error: 'forbidden' }, 403)
    await next()
  }
  const statusUrl = (u: User) => `${d.cfg.publicBaseUrl}/s/${u.statusToken}`

  app.get('/api/health', (c) => c.json({ ok: true, service: 'recall-api', demo: d.cfg.demoMode, ts: d.now().toISOString() }))

  // --------------------------------------------------------------- pairing
  app.post('/api/pair/start', rateLimit(10, 60_000), async (c) => {
    const r = await d.pairing.start()
    return c.json({ ...r, instructions: `Send /pair ${r.code} to the Recall bot`, ...(d.cfg.demoMode ? { demo: true } : {}) })
  })

  app.get('/api/pair/status', async (c) => {
    const dev = await d.pairing.deviceFromToken(c.req.header('authorization')?.replace(/^Bearer\s+/i, ''))
    if (!dev) return c.json({ error: 'unknown device' }, 401)
    const user = dev.userId ? await d.store.getUser(dev.userId) : undefined
    return c.json({ paired: Boolean(user), name: user?.displayName, googleConnected: d.cfg.demoMode ? Boolean(user) : Boolean(user?.googleTokensEnc) })
  })

  app.post('/internal/pair/claim', internal, async (c) => {
    const body = await c.req.json<{ code?: string; telegram?: { id?: number; username?: string; first_name?: string; last_name?: string } }>()
    if (!body.code || typeof body.telegram?.id !== 'number') return c.json({ error: 'code and telegram.id required' }, 400)
    const { user, googleConnectUrl } = await d.pairing.claim(body.code, { id: body.telegram.id, username: body.telegram.username, first_name: body.telegram.first_name, last_name: body.telegram.last_name })
    return c.json({ userId: user.id, name: user.displayName, googleConnectUrl, statusUrl: statusUrl(user) })
  })

  app.get('/internal/users/by-telegram/:id', internal, async (c) => {
    const user = await d.store.getUserByTelegramId(Number(c.req.param('id')!))
    if (!user) return c.json({ error: 'not found' }, 404)
    return c.json({ userId: user.id, name: user.displayName, googleConnected: Boolean(user.googleTokensEnc), googleConnectUrl: d.google.connectUrl(user.id), statusUrl: statusUrl(user) })
  })

  if (d.cfg.demoMode) {
    // Keyless demo: pair without Telegram. Never mounted in production.
    app.get('/demo/pending-code', (c) => c.json({ code: d.pairing.lastIssuedCode ?? null }))
    app.post('/demo/claim', async (c) => {
      const { code } = await c.req.json<{ code?: string }>()
      const { user } = await d.pairing.claim(String(code ?? ''), { id: 1, first_name: 'Megh', username: 'megh_demo' })
      const ready = user.tz === 'UTC' ? await d.store.updateUser(user.id, { tz: process.env.DEMO_TZ || 'Asia/Dubai', googleEmail: 'megh@recall.demo' }) : user
      await seedDemo(d, ready)
      return c.json({ ok: true, statusUrl: statusUrl(user) })
    })
    // What the bot would have sent (no TELEGRAM_BOT_TOKEN in demo).
    app.get('/demo/outbox', (c) => c.json(d.messenger instanceof FakeMessenger ? d.messenger.outbox : []))
  }

  // ---------------------------------------------------------------- google
  app.get('/oauth/google/start', (c) => {
    if (!d.google.configured) return c.html(simplePage('Google not configured', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server.'), 503)
    const url = d.google.authorizeUrl(c.req.query('state') ?? '')
    if (!url) return c.html(simplePage('Link expired', 'Ask the Recall bot for a new link.'), 400)
    return c.redirect(url)
  })

  app.get('/oauth/google/callback', async (c) => {
    const code = c.req.query('code')
    const state = c.req.query('state')
    if (!code || !state) return c.html(simplePage('Not connected', c.req.query('error') ? 'Google sign-in was cancelled.' : 'Missing code.'), 400)
    try {
      const { userId, email } = await d.google.handleCallback(code, state)
      d.bus.emit('google.connected', { userId, email })
      return c.html(simplePage('Calendar connected ✓', 'You can close this tab and look at your glasses.'))
    } catch (err) {
      console.error('[oauth] callback failed', err)
      return c.html(simplePage('Not connected', 'That link has expired. Ask the Recall bot for a new one.'), 400)
    }
  })

  // ---------------------------------------------------------------- device
  app.get('/api/me', device, async (c) => {
    const u = c.get('user')
    return c.json({ name: u.displayName, tz: u.tz, statusUrl: statusUrl(u), googleConnected: d.cfg.demoMode || Boolean(u.googleTokensEnc) })
  })

  app.get('/api/next', device, async (c) => {
    const u = c.get('user')
    const meeting = await d.meetings.next(u)
    return c.json({ meeting, declines: d.glass.takePending(u.id) })
  })

  app.get('/api/late/options', device, async (c) => {
    const eventId = c.req.query('eventId')
    if (!eventId) return c.json({ error: 'eventId required' }, 400)
    const { options } = await d.meetings.lateOptions(c.get('user'), eventId)
    return c.json({ options })
  })

  app.post('/api/late', device, async (c) => {
    const { eventId, optionId } = await c.req.json<{ eventId?: string; optionId?: string }>()
    if (!eventId || !optionId) return c.json({ error: 'eventId and optionId required' }, 400)
    const { action, confirmText } = await d.meetings.stage(c.get('user'), eventId, optionId)
    return c.json({ actionId: action.id, confirmText })
  })

  app.post('/api/actions/:id/confirm', device, async (c) => {
    const { action, resultText } = await d.meetings.confirm(c.get('user'), c.req.param('id')!)
    return c.json({ actionId: action.id, status: action.status, resultText, undoSeconds: 5 })
  })

  app.post('/api/actions/:id/undo', device, async (c) => {
    const { action, resultText } = await d.meetings.undo(c.get('user'), c.req.param('id')!)
    return c.json({ actionId: action.id, status: action.status, resultText })
  })

  // Mic state for Glass Status: the glasses report listening/processing/off.
  app.post('/api/capture', device, async (c) => {
    const { state, captureId } = await c.req.json<{ state?: string; captureId?: string }>()
    if (state !== 'listening' && state !== 'processing' && state !== 'off') return c.json({ error: 'state must be listening|processing|off' }, 400)
    const u = c.get('user')
    await d.glass.setState(u, state, captureId)
    return c.json({ declined: d.glass.isDeclined(u.id, captureId), pending: d.glass.takePending(u.id) })
  })

  app.post('/api/voice', device, async (c) => {
    const u = c.get('user')
    const mode = c.req.query('mode') === 'note' ? 'note' : 'command'
    const eventId = c.req.query('eventId') || undefined
    const captureId = c.req.query('captureId') || undefined
    const personId = c.req.query('personId') || undefined
    const buf = new Uint8Array(await c.req.arrayBuffer())
    if (buf.byteLength > MAX_AUDIO_BYTES) return c.json({ error: 'audio too long' }, 413)
    if (mode === 'note' && d.glass.isDeclined(u.id, captureId)) {
      await d.glass.setState(u, 'off', captureId)
      d.glass.takePending(u.id) // the lens shows it now, so it isn't shown again on the next poll
      return c.json({ kind: 'declined', byName: d.glass.declinedBy(u.id, captureId) }, 409)
    }
    await d.glass.setState(u, 'processing', captureId)
    try {
      const hint = d.cfg.demoMode ? c.req.header('x-demo-transcript') ?? undefined : undefined
      const transcript = await d.transcriber.transcribe(buf, hint, await vocabularyFor(d, u, eventId))
      if (!transcript) return c.json({ kind: 'empty', message: "Didn't catch that" })
      if (mode === 'note') {
        const note = await d.notes.propose(u, transcript, { captureId, eventId, personId })
        return c.json({ kind: 'note', noteId: note.id, personName: note.personName, lines: d.notes.lensLines(note, u.tz), commitments: note.commitments, dropped: note.dropped })
      }
      if (!eventId) return c.json({ kind: 'clarify', message: 'No meeting selected' })
      const intent = await d.interpreter.command(transcript, { attendees: [] })
      if (intent.intent === 'push' && intent.minutes) {
        const r = await d.meetings.stagePush(u, eventId, intent.minutes)
        return c.json({ kind: 'confirm', actionId: r.action.id, confirmText: r.confirmText, transcript })
      }
      if (intent.intent === 'late_note') {
        const r = await d.meetings.stageLate(u, eventId, intent.minutes ?? 10)
        return c.json({ kind: 'confirm', actionId: r.action.id, confirmText: r.confirmText, transcript })
      }
      if (intent.intent === 'move_to' && intent.target_time_text) {
        const r = await d.meetings.stageMoveTo(u, eventId, intent.target_time_text)
        return c.json({ kind: 'confirm', actionId: r.action.id, confirmText: r.confirmText, transcript })
      }
      return c.json({ kind: 'clarify', message: 'Try "push 15" or "tell them 10 late"', transcript })
    } finally {
      await d.glass.setState(u, 'off', captureId)
    }
  })

  app.post('/api/notes/:id/confirm', device, async (c) => {
    const { person, commitments } = await d.notes.confirm(c.get('user'), c.req.param('id')!)
    const shared = Boolean(person.linkedUserId)
    return c.json({ personId: person.id, personName: person.displayName, commitments, receiptSent: shared, resultText: shared ? `Saved · ${person.displayName.split(' ')[0]} gets a receipt` : 'Saved privately' })
  })

  app.post('/api/notes/:id/discard', device, async (c) => {
    await d.notes.discard(c.get('user'), c.req.param('id')!)
    return c.json({ ok: true, resultText: 'Discarded' })
  })

  app.post('/api/same-card', device, async (c) => {
    const { personId, eventId } = await c.req.json<{ personId?: string; eventId?: string }>()
    if (!personId) return c.json({ error: 'personId required' }, 400)
    const u = c.get('user')
    const card = await d.sameCards.create(u, personId, eventId)
    return c.json({ card, counterpartLink: d.sameCards.counterpartLink(card), lens: await d.sameCards.lensView(card, u.tz) })
  })

  app.get('/api/same-card/:id', device, async (c) => {
    const u = c.get('user')
    const card = await d.sameCards.get(c.req.param('id')!)
    if (card.userA !== u.id) return c.json({ error: 'not found' }, 404)
    return c.json({ card, lens: await d.sameCards.lensView(card, u.tz) })
  })

  app.post('/api/same-card/:id/lock', device, async (c) => {
    const u = c.get('user')
    const card = await d.sameCards.lock(c.req.param('id')!, 'a', { userId: u.id })
    return c.json({ card, lens: await d.sameCards.lensView(card, u.tz) })
  })

  app.get('/api/ledger', device, async (c) => {
    const entries = await d.ledger.list(c.get('user').id)
    return c.json({ entries, ...verifyChain(entries) })
  })

  // Telegram workstream: side B of a Same Card when B is a linked Recall user.
  app.get('/internal/same-card/:id', internal, async (c) => c.json({ card: await d.sameCards.get(c.req.param('id')!) }))
  app.post('/internal/same-card/:id/lock', internal, async (c) => {
    const { telegramId } = await c.req.json<{ telegramId?: number }>()
    const user = typeof telegramId === 'number' ? await d.store.getUserByTelegramId(telegramId) : undefined
    if (!user) return c.json({ error: 'unknown telegram user' }, 404)
    return c.json({ card: await d.sameCards.lock(c.req.param('id')!, 'b', { userId: user.id }) })
  })

  // ------------------------------------------- public: profile photos (signed links)
  app.get('/p/:signed', rateLimit(300, 60_000), async (c) => {
    const id = verifySignedId(c.req.param('signed')!, d.cfg.linkSecret, 'photo')
    const person = id ? await d.store.getPerson(id) : undefined
    const m = person?.photoUrl?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/)
    if (!m) return c.body(null, 404)
    return c.body(Buffer.from(m[2], 'base64'), 200, { 'content-type': m[1], 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' })
  })

  // ------------------------------------------------- public: Glass Status
  app.get('/s/:token', rateLimit(60, 60_000), async (c) => {
    const view = await d.glass.view(c.req.param('token')!)
    if (!view) return c.html(simplePage('Not found', 'This status link is not valid.'), 404)
    const owner = await d.store.getUserByStatusToken(c.req.param('token')!)
    return c.html(glassStatusPage(c.req.param('token')!, view.wearer, owner ? d.connect.link(owner) : undefined))
  })
  app.get('/s/:token/state', rateLimit(120, 60_000), async (c) => {
    const view = await d.glass.view(c.req.param('token')!)
    return view ? c.json(view) : c.json({ error: 'not found' }, 404)
  })
  app.get('/s/:token/stream', rateLimit(30, 60_000), async (c) => {
    const user = await d.store.getUserByStatusToken(c.req.param('token')!)
    if (!user) return c.json({ error: 'not found' }, 404)
    return streamSSE(c, async (stream) => {
      const unsub = d.glass.subscribe(user, (v) => void stream.writeSSE({ data: JSON.stringify(v) }))
      stream.onAbort(unsub)
      const initial = await d.glass.view(user.statusToken)
      await stream.writeSSE({ data: JSON.stringify(initial) })
      while (!stream.aborted && !stream.closed) {
        await stream.sleep(15_000)
        await stream.writeSSE({ event: 'ping', data: '' })
      }
      unsub()
    })
  })
  app.post('/s/:token/decline', rateLimit(5, 60_000), async (c) => {
    const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string })
    const view = await d.glass.decline(c.req.param('token')!, String(body.name ?? ''))
    return view ? c.json(view) : c.json({ error: 'not found' }, 404)
  })

  // ------------------------------------------- public: Same Card link (B)
  const linkView = async (token: string) => {
    const ref = d.sameCards.resolveLink(token)
    if (!ref) return null
    const card = await d.sameCards.get(ref.cardId).catch(() => null)
    if (!card) return null
    const userA = await d.store.getUser(card.userA)
    const person = await d.store.getPerson(card.personId)
    return { card, fromName: userA?.displayName ?? 'Your contact', toName: person?.displayName ?? 'you' }
  }
  app.get('/l/:token', rateLimit(60, 60_000), async (c) => {
    const v = await linkView(c.req.param('token')!)
    if (!v) return c.html(simplePage('Link expired', 'Ask for a new link.'), 404)
    return c.html(
      sameCardPage(c.req.param('token')!, {
        fromName: v.fromName.split(' ')[0],
        toName: v.toName,
        theirItems: v.card.items.filter((i) => i.owner === 'a').map((i) => i.what),
        yourItems: v.card.items.filter((i) => i.owner === 'b').map((i) => i.what),
        locked: v.card.status === 'locked',
        lockedByYou: Boolean(v.card.lockedBAt),
        followUp: v.card.followUps?.b,
      }),
    )
  })
  app.post('/l/:token/lock', rateLimit(10, 60_000), async (c) => {
    const v = await linkView(c.req.param('token')!)
    if (!v) return c.json({ error: 'link expired' }, 404)
    const card = await d.sameCards.lock(v.card.id, 'b')
    return c.json({ status: card.status, lockedA: Boolean(card.lockedAAt), lockedB: Boolean(card.lockedBAt) })
  })

  // ------------------------------------------------------ Telegram + Mini App
  mountMiniApp(app, d)
  if (opts.bot) {
    // Telegram sends X-Telegram-Bot-Api-Secret-Token; grammY rejects anything else.
    app.post('/api/telegram/webhook', webhookCallback(opts.bot, 'hono', { secretToken: d.cfg.telegram.webhookSecret }))
  }
  const miniAppRoot = resolve(d.cfg.miniAppDir)
  if (existsSync(resolve(miniAppRoot, 'index.html'))) {
    app.get('/app', (c) => c.redirect('/app/'))
    app.use('/app/*', serveStatic({ root: miniAppRoot, rewriteRequestPath: (p) => p.replace(/^\/app/, '') || '/' }))
    app.get('/app/*', serveStatic({ root: miniAppRoot, path: 'index.html' }))
  } else {
    app.get('/app/*', (c) => c.html(simplePage('Mini App not built', 'Run npm run build in telegram-app/.'), 503))
  }
  // Public landing page (also the Google OAuth homepage URL) and its assets, from backend/site.
  const siteRoot = resolve(d.cfg.siteDir)
  if (existsSync(resolve(siteRoot, 'index.html'))) {
    app.use('/site/*', serveStatic({ root: siteRoot, rewriteRequestPath: (p) => p.replace(/^\/site/, '') }))
    app.get('/', serveStatic({ root: siteRoot, path: 'index.html' }))
  } else {
    app.get('/', (c) => c.redirect('/app/'))
  }
  app.get('/privacy', (c) => c.html(privacyPage()))

  return app
}
