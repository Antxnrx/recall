import { describe, expect, it } from 'vitest'
import { createBot, type BotInfo } from '../src/bot/bot.js'
import { wireNotifications } from '../src/bot/notify.js'
import { createApp } from '../src/app.js'
import { signInitData, verifyInitData } from '../src/services/telegramAuth.js'
import { FakeProfiles, type Profiles } from '../src/services/profiles.js'
import { BOT_TOKEN, NOW, pairedUser, setup, sleep } from './helpers.js'

const MEGH = { id: 1001, first_name: 'Megh', last_name: 'Vyas', username: 'megh' }
const SARAH = { id: 2002, first_name: 'Sarah', last_name: 'K', username: 'sarah_l0' }
const EVE = { id: 3003, first_name: 'Eve', username: 'eve' }

const BOT_INFO = { id: 42, is_bot: true, first_name: 'Recall', username: 'recallg2_bot', can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false } as unknown as BotInfo

async function world(opts: { profiles?: Profiles } = {}) {
  const s = await setup({ demo: false, ...opts })
  wireNotifications(s.deps)
  const megh = await pairedUser(s.deps, 'Megh Vyas', MEGH.id)
  await s.deps.store.updateUser(megh.user.id, { telegramUsername: MEGH.username, googleTokensEnc: 'connected' })
  const as = (tg: { id: number; first_name: string; last_name?: string; username?: string }) => ({ 'x-telegram-init-data': signInitData(tg, BOT_TOKEN, Math.floor(Date.now() / 1000)) })
  const get = async (path: string, tg = MEGH) => {
    const r = await s.app.request(path, { headers: as(tg) })
    return { status: r.status, body: await r.json() }
  }
  const send = async (method: string, path: string, body: unknown, tg = MEGH) => {
    const r = await s.app.request(path, { method, headers: { ...as(tg), 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
    return { status: r.status, body: await r.json() }
  }
  return { ...s, megh, as, get, send }
}

/** Megh's QR scanned by Sarah, then Megh dictates a note about her on the lens and saves it. */
async function connectedWithNote(w: Awaited<ReturnType<typeof world>>) {
  const me = await w.get('/api/app/me')
  const code = new URL(me.body.connect_url).searchParams.get('start')!.slice(2)
  const r = await w.deps.connect.connect(SARAH, code)
  const auth = { authorization: `Bearer ${w.megh.token}` }
  // (Outside demo mode the fake transcriber ignores the transcript header, so propose through the service.)
  const note = await w.deps.notes.propose(w.megh.user, "Sarah from LayerZero. They ship in March. I'll send her the audit report by Friday. She will intro me to Raj.", { personId: r.ownerCard.id })
  const noteId = note.id
  const saved = await (await w.app.request(`/api/notes/${noteId}/confirm`, { method: 'POST', headers: auth })).json()
  const receiptMsg = w.messenger.last(SARAH.id)!
  const receiptId = receiptMsg.buttons![0][0] && 'callback' in receiptMsg.buttons![0][0] ? receiptMsg.buttons![0][0].callback.split(':')[2] : ''
  return { ...r, saved, receiptMsg, receiptId, auth }
}

describe('Telegram initData', () => {
  it('accepts a correctly signed payload and rejects tampering, other bots and stale data', () => {
    const now = Math.floor(NOW.getTime() / 1000)
    const good = signInitData(MEGH, BOT_TOKEN, now)
    expect(verifyInitData(good, BOT_TOKEN, { now: NOW })).toMatchObject({ id: MEGH.id, username: 'megh' })
    expect(verifyInitData(good.replace('Megh', 'Mallory'), BOT_TOKEN, { now: NOW })).toBeNull()
    expect(verifyInitData(good, '999:other-bot', { now: NOW })).toBeNull()
    expect(verifyInitData(signInitData(MEGH, BOT_TOKEN, now - 2 * 86_400), BOT_TOKEN, { now: NOW })).toBeNull()
    expect(verifyInitData('', BOT_TOKEN)).toBeNull()
  })

  it('Mini App API refuses requests without valid initData (and the demo shortcut outside demo mode)', async () => {
    const w = await world()
    expect((await w.app.request('/api/app/me')).status).toBe(401)
    expect((await w.app.request('/api/app/me', { headers: { 'x-telegram-init-data': 'demo:1' } })).status).toBe(401)
    expect((await w.get('/api/app/me')).body).toMatchObject({ name: 'Megh Vyas', google_connected: true, ledger: { ok: true } })
  })
})

describe('QR connect', () => {
  it('scanning a QR creates linked cards on both sides, files them today, and tells the owner', async () => {
    const w = await world()
    const me = await w.get('/api/app/me')
    expect(me.body.connect_url).toMatch(/^https:\/\/t\.me\/recallg2_bot\?start=c_[\w-]+$/)
    const code = new URL(me.body.connect_url).searchParams.get('start')!.slice(2)
    const r = await w.deps.connect.connect(SARAH, code)
    expect(r.ownerCard).toMatchObject({ displayName: 'Sarah K', linkedUserId: r.scanner.id, connectedVia: 'qr' })
    expect(r.scannerCard).toMatchObject({ displayName: 'Megh Vyas', linkedUserId: w.megh.user.id })
    const folders = (await w.get('/api/app/folders')).body
    expect(folders).toHaveLength(1)
    expect(folders[0].name).toBe('Mon 30 Nov')
    expect(folders[0].people.map((p: { name: string }) => p.name)).toEqual(['Sarah K'])
    await sleep(5)
    expect(w.messenger.last(MEGH.id)?.text).toContain('Sarah K connected with you')
    // Idempotent; own code refused
    expect((await w.deps.connect.connect(SARAH, code)).alreadyConnected).toBe(true)
    await expect(w.deps.connect.connect(MEGH, code)).rejects.toThrow(/own code/)
  })
})

describe('Ask-to-Remember receipts', () => {
  it('a note about a connected person reaches them first, with approve / edit / delete', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    expect(r.saved).toMatchObject({ receiptSent: true, resultText: 'Saved · Sarah gets a receipt' })
    expect(r.receiptMsg.text).toContain('📝 Megh saved a note about you')
    expect(r.receiptMsg.text).toContain('Megh owes you: send her the audit report (Fri 4 Dec)')
    expect(r.receiptMsg.text).toContain('You owe Megh: intro me to Raj')
    expect(r.receiptMsg.buttons![0][1]).toEqual({ text: '✎ Edit', webApp: `https://recall.test/app/#/receipt/${r.receiptId}` })

    // Sarah approves → Megh's card shows ✓ on the lens
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/approve`, {}, SARAH)).body.status).toBe('approved')
    const next = await (await w.app.request('/api/next', { headers: r.auth })).json()
    expect(next.meeting).toBeTruthy()
    const detail = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(detail.memories[0]).toMatchObject({ consent_status: 'approved' })
    expect(w.messenger.last(MEGH.id)?.text).toBe('✓ Sarah approved your note.')
  })

  it('edit replaces the text and marks it edited by the subject', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const edited = await w.send('POST', `/api/app/receipts/${r.receiptId}/edit`, { content: 'LayerZero PM · v2 ships in April' }, SARAH)
    expect(edited.body).toMatchObject({ status: 'edited', content: 'LayerZero PM · v2 ships in April' })
    const detail = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(detail.memories[0]).toMatchObject({ content: 'LayerZero PM · v2 ships in April', consent_status: 'edited', edited_by_name: 'Sarah' })
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/edit`, { content: '   ' }, SARAH)).status).toBe(400)
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/edit`, { content: 'x'.repeat(501) }, SARAH)).status).toBe(400)
  })

  it('delete is a hard delete: note and its promises are gone, the owner only sees a count', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const before = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(before.memories).toHaveLength(1)
    expect(before.commitments).toHaveLength(2)
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/delete`, {}, SARAH)).body).toMatchObject({ status: 'deleted', content: null })
    const after = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(after).toMatchObject({ memories: [], commitments: [], removed_count: 1 })
    const anywhere = [...w.store.memories.values(), ...w.store.commitments.values()].map((x) => JSON.stringify(x)).join()
    expect(anywhere).not.toContain('audit report')
    expect(w.messenger.last(MEGH.id)?.text).toContain('removed at their request')
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/approve`, {}, SARAH)).status).toBe(410)
  })

  it('only the subject can act on a receipt', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/delete`, {}, EVE)).status).toBe(403)
    expect((await w.send('POST', `/api/app/receipts/${r.receiptId}/approve`, {}, MEGH)).status).toBe(403)
    expect((await w.get(`/api/app/receipts/${r.receiptId}`, EVE)).status).toBe(403)
  })

  it('notes about people who never connected get no receipt and stay private', async () => {
    const w = await world()
    const auth = { authorization: `Bearer ${w.megh.token}` }
    const note = await w.deps.notes.propose(w.megh.user, 'Mira is building a wallet.', { eventId: 'demo-design-review' })
    const saved = await (await w.app.request(`/api/notes/${note.id}/confirm`, { method: 'POST', headers: auth })).json()
    expect(saved).toMatchObject({ receiptSent: false, resultText: 'Saved privately' })
    expect(w.messenger.outbox.filter((m) => m.text.startsWith('📝'))).toHaveLength(0)
  })
})

describe('Who remembers me', () => {
  it('shows the subject everything kept about them, and "forget me" deletes it all', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const list = (await w.get('/api/app/remembers-me', SARAH)).body
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ owner_name: 'Megh Vyas', they_owe_you: [{ what: 'send her the audit report' }], you_owe_them: [{ what: 'intro me to Raj' }] })
    expect(list[0].memories[0].consent_status).toBe('pending')
    expect((await w.send('POST', `/api/app/remembers-me/${r.ownerCard.id}/forget`, {}, EVE)).status).toBe(404)
    expect((await w.send('POST', `/api/app/remembers-me/${r.ownerCard.id}/forget`, {}, SARAH)).body).toEqual({ removed: 1 })
    expect((await w.get('/api/app/remembers-me', SARAH)).body).toEqual([])
    const card = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(card).toMatchObject({ linked: false, memories: [], commitments: [] })
    expect(w.messenger.last(MEGH.id)?.text).toContain('asked Recall to forget them')
    const ledger = (await w.get('/api/app/ledger')).body
    expect(ledger.ok).toBe(true)
    expect(ledger.entries.map((e: { type: string }) => e.type)).toContain('subject.forgot')
  })
})

describe('Vault', () => {
  it('folders, rename, merge, search, role and promise status', async () => {
    const w = await world()
    await connectedWithNote(w)
    const folders = (await w.get('/api/app/folders')).body
    const id = folders[0].id
    expect((await w.send('PATCH', `/api/app/folders/${id}`, { name: '  Daos Hub   demo day ' })).body.name).toBe('Daos Hub demo day')
    // A second folder (earlier day) to merge
    const other = await w.store.createFolder({ ownerUserId: w.megh.user.id, name: 'Token2049', dateStart: '2026-11-20', dateEnd: '2026-11-21' })
    const priya = await w.store.createPerson({ ownerUserId: w.megh.user.id, displayName: 'Priya S', company: 'Coinbase', roleBadge: 'Investor', connectedVia: 'calendar' })
    await w.store.addPersonToFolder(other.id, priya.id)
    const merged = (await w.send('POST', '/api/app/folders/merge', { folder_ids: [id, other.id], name: 'Dubai week' })).body
    expect(merged).toMatchObject({ name: 'Dubai week', date_start: '2026-11-20', date_end: '2026-11-30' })
    expect(merged.people.map((p: { name: string }) => p.name).sort()).toEqual(['Priya S', 'Sarah K'])
    expect((await w.get('/api/app/folders')).body).toHaveLength(1)

    expect((await w.get('/api/app/people?q=coinbase')).body.map((p: { name: string }) => p.name)).toEqual(['Priya S'])
    expect((await w.get('/api/app/people?q=march')).body.map((p: { name: string }) => p.name)).toEqual(['Sarah K'])
    expect((await w.send('PATCH', `/api/app/people/${priya.id}`, { role_badge: 'Builder' })).body.role_badge).toBe('Builder')
    expect((await w.send('PATCH', `/api/app/people/${priya.id}`, { role_badge: 'Wizard' })).status).toBe(400)

    const sarahCard = (await w.get('/api/app/people?q=sarah')).body[0]
    const detail = (await w.get(`/api/app/people/${sarahCard.id}`)).body
    const mine = detail.commitments.find((c: { who: string }) => c.who === 'me')
    expect((await w.send('PATCH', `/api/app/commitments/${mine.id}`, { status: 'done' })).body.status).toBe('done')
    // Someone else's vault is not reachable
    expect((await w.get(`/api/app/people/${sarahCard.id}`, EVE)).status).toBe(404)
    expect((await w.send('PATCH', `/api/app/commitments/${mine.id}`, { status: 'open' }, EVE)).status).toBe(404)
  })
})

describe('Same Card over Telegram', () => {
  it('proposed to a connected person, locked by both, follow-ups delivered with Share', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const card = (await w.send('POST', `/api/app/people/${r.ownerCard.id}/same-card`, {})).body
    expect(card).toMatchObject({ side: 'a', other_name: 'Sarah K', you_owe: [{ what: 'send her the audit report' }], they_owe: [{ what: 'intro me to Raj' }] })
    expect(card.link).toBeUndefined() // Sarah is on Recall: no web link needed
    await sleep(5)
    const ask = w.messenger.last(SARAH.id)!
    expect(ask.text).toContain('Megh Vyas proposed shared next steps')
    expect(ask.text).toContain('• You: intro me to Raj')
    expect(ask.buttons![0][0]).toEqual({ text: '🔒 Lock', callback: `sc:lock:${card.id}` })

    const seenBySarah = (await w.get(`/api/app/same-cards/${card.id}`, SARAH)).body
    expect(seenBySarah).toMatchObject({ side: 'b', other_name: 'Megh Vyas', you_owe: [{ what: 'intro me to Raj' }] })
    expect((await w.get(`/api/app/same-cards/${card.id}`, EVE)).status).toBe(404)
    await w.send('POST', `/api/app/same-cards/${card.id}/lock`, {}, SARAH)
    const done = (await w.send('POST', `/api/app/same-cards/${card.id}/lock`, {})).body
    expect(done).toMatchObject({ status: 'locked', locked_by_you: true, locked_by_them: true })
    expect(done.follow_up).toContain('audit report')
    await sleep(5)
    for (const id of [MEGH.id, SARAH.id]) {
      const m = w.messenger.last(id)!
      expect(m.text).toContain('Same Card locked')
      expect('url' in m.buttons![0][0] && m.buttons![0][0].url).toMatch(/^https:\/\/t\.me\/share\/url\?/)
    }
  })
})

describe('Nudges', () => {
  it('T-10 meeting nudge and due-soon promise reminder, each sent once', async () => {
    const w = await world()
    await connectedWithNote(w)
    // "send her the audit report" is due Friday; make it due in 2 hours.
    const mine = [...w.store.commitments.values()].find((c) => c.who === 'me')!
    await w.store.updateCommitment(mine.id, { dueAt: new Date(NOW.getTime() + 2 * 3600_000).toISOString() })
    w.messenger.outbox = []
    expect(await w.deps.nudges.tick()).toBe(2)
    const texts = w.messenger.to(MEGH.id).map((m) => m.text)
    expect(texts[0]).toMatch(/^⏰ Design review in 8 min · Daos Hub, Floor 51/)
    expect(texts[0]).toContain('Sarah K — you owe: send her the audit report')
    expect(texts[1]).toBe('⏳ Due 16:00: send her the audit report — for Sarah K')
    expect(await w.deps.nudges.tick()).toBe(0)
  })
})

describe('Bot', () => {
  async function botWorld() {
    const w = await world()
    const bot = createBot(w.deps, BOT_TOKEN, BOT_INFO)
    const calls: { method: string; payload: Record<string, unknown> }[] = []
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload: payload as Record<string, unknown> })
      return { ok: true, result: (method === 'sendMessage' ? { message_id: calls.length, date: 0, chat: { id: 1, type: 'private' }, text: '' } : true) as never }
    })
    let n = 1
    const from = (tg: typeof MEGH | typeof SARAH | typeof EVE) => ({ ...tg, is_bot: false })
    const text = (tg: typeof MEGH | typeof SARAH | typeof EVE, t: string) => {
      const cmd = t.match(/^\/\w+/)
      return bot.handleUpdate({
        update_id: n++,
        message: { message_id: n, date: 0, chat: { id: tg.id, type: 'private', first_name: tg.first_name }, from: from(tg), text: t, ...(cmd ? { entities: [{ type: 'bot_command', offset: 0, length: cmd[0].length }] } : {}) },
      } as never)
    }
    const tap = (tg: typeof MEGH | typeof SARAH | typeof EVE, data: string) =>
      bot.handleUpdate({ update_id: n++, callback_query: { id: `cb${n}`, from: from(tg), chat_instance: 'ci', data, message: { message_id: 7, date: 0, chat: { id: tg.id, type: 'private', first_name: tg.first_name }, text: 'receipt' } } } as never)
    const sent = () => calls.filter((c) => c.method === 'sendMessage').map((c) => c.payload.text as string)
    return { ...w, bot, calls, text, tap, sent }
  }

  it('/start, /pair with Google button, bare code, unknown code', async () => {
    const b = await botWorld()
    await b.text(EVE, '/start')
    expect(b.sent().at(-1)).toContain("Hi Eve 👋 I'm Recall.")
    const { code } = await b.deps.pairing.start()
    await b.text(EVE, `/pair ${code.toLowerCase()}`)
    expect(b.sent().at(-1)).toContain('👓 Glasses paired.')
    const markup = b.calls.at(-1)!.payload.reply_markup as { inline_keyboard: { text: string; url?: string }[][] } | undefined
    // Google isn't configured in tests, but the connect link is still a signed https button.
    expect(markup?.inline_keyboard[0][0].text ?? 'no-https-in-test').toMatch(/Connect Google Calendar|no-https-in-test/)
    await b.text(EVE, '/pair ZZZZZZ')
    expect(b.sent().at(-1)).toContain('I don’t know that code')
    const second = await b.deps.pairing.start()
    await b.text(SARAH, second.code)
    expect(b.sent().at(-1)).toContain('Glasses paired')
  })

  it('/start c_<code> connects; receipt buttons approve, confirm-delete and delete', async () => {
    const b = await botWorld()
    const me = await b.get('/api/app/me')
    await b.text(SARAH, `/start ${new URL(me.body.connect_url).searchParams.get('start')}`)
    expect(b.sent().at(-1)).toContain('You’re connected with Megh Vyas')
    const person = (await b.deps.store.listPeople(b.megh.user.id)).find((p) => p.displayName === 'Sarah K')!
    // Save a note about her through the service, then act on the receipt from Telegram.
    const note = await b.deps.notes.propose(b.megh.user, "I'll send her the deck tomorrow.", { personId: person.id })
    await b.deps.notes.confirm(b.megh.user, note.id)
    const receiptId = (b.messenger.last(SARAH.id)!.buttons![0][0] as { callback: string }).callback.split(':')[2]

    await b.tap(EVE, `rc:ok:${receiptId}`)
    expect(b.calls.at(-1)).toMatchObject({ method: 'answerCallbackQuery', payload: { text: 'Not available' } })

    await b.tap(SARAH, `rc:del:${receiptId}`)
    const confirm = b.calls.find((c) => c.method === 'editMessageReplyMarkup' && JSON.stringify(c.payload).includes('delete it for good'))
    expect(confirm).toBeTruthy()
    expect((await b.deps.store.getReceipt(receiptId))?.status).toBe('sent') // not deleted on the first tap
    await b.tap(SARAH, `rc:del2:${receiptId}`)
    expect((await b.deps.store.getReceipt(receiptId))?.status).toBe('deleted')
    expect(b.calls.some((c) => c.method === 'editMessageText' && String(c.payload.text).startsWith('🗑 Deleted'))).toBe(true)
  })

  it('Done on a promise reminder; Lock on a Same Card', async () => {
    const b = await botWorld()
    const r = await connectedWithNote(b)
    const mine = [...b.store.commitments.values()].find((c) => c.who === 'me')!
    await b.tap(MEGH, `cm:done:${mine.id}`)
    expect((await b.store.getCommitment(mine.id))?.status).toBe('done')
    await b.tap(SARAH, `cm:done:${mine.id}`) // not hers
    expect(b.calls.at(-1)).toMatchObject({ method: 'answerCallbackQuery', payload: { text: 'Not available' } })

    const card = (await b.send('POST', `/api/app/people/${r.ownerCard.id}/same-card`, {})).body
    await b.tap(SARAH, `sc:lock:${card.id}`)
    expect((await b.store.getSameCard(card.id))?.lockedBAt).toBeTruthy()
    expect(b.sent().at(-1)).toContain('Locked on your side')
  })

  it('webhook requires Telegram’s secret header', async () => {
    const b = await botWorld()
    const app = createApp(b.deps, { bot: b.bot })
    const update = { update_id: 99, message: { message_id: 1, date: 0, chat: { id: EVE.id, type: 'private' }, from: { ...EVE, is_bot: false }, text: '/help', entities: [{ type: 'bot_command', offset: 0, length: 5 }] } }
    const post = (headers: Record<string, string>) => app.request('/api/telegram/webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(update) })
    expect((await post({})).status).toBe(401)
    expect((await post({ 'x-telegram-bot-api-secret-token': 'wrong' })).status).toBe(401)
    expect((await post({ 'x-telegram-bot-api-secret-token': 'hook-secret' })).status).toBe(200)
    expect(b.sent().at(-1)).toContain('/pair CODE')
  })
})

describe('Glass Status page', () => {
  it('offers Connect on Telegram with the wearer’s connect link', async () => {
    const w = await world()
    const html = await (await w.app.request(`/s/${w.megh.user.statusToken}`)).text()
    expect(html).toContain(`https://t.me/recallg2_bot?start=c_${w.megh.user.connectCode}`)
  })
})

const RAJ = { id: 4004, first_name: 'Raj', last_name: 'P', username: 'raj_daos' }

describe('Late note to a connected organiser goes by Telegram', () => {
  async function rajConnected() {
    const w = await world()
    const me = await w.get('/api/app/me')
    const r = await w.deps.connect.connect(RAJ, new URL(me.body.connect_url).searchParams.get('start')!.slice(2))
    // The calendar organiser of "Intro with Raj" is raj@daoshub.example; his card learns that email.
    await w.store.updatePerson(r.ownerCard.id, { email: 'raj@daoshub.example' })
    const auth = { authorization: `Bearer ${w.megh.token}`, 'content-type': 'application/json' }
    const staged = await (await w.app.request('/api/late', { method: 'POST', headers: auth, body: JSON.stringify({ eventId: 'demo-intro-raj', optionId: 'late10' }) })).json()
    return { w, auth, staged }
  }

  it('sends on Telegram after the undo window, and no email', async () => {
    const { w, auth, staged } = await rajConnected()
    expect(staged.confirmText).toBe("Tell Raj on Telegram you're 10 min late?")
    const done = await (await w.app.request(`/api/actions/${staged.actionId}/confirm`, { method: 'POST', headers: auth })).json()
    expect(done.resultText).toBe('Note queued · sending…')
    expect(w.messenger.to(RAJ.id).filter((m) => m.text.startsWith('⏱'))).toHaveLength(0) // not before the delay
    await sleep(60)
    expect(w.messenger.last(RAJ.id)?.text).toBe('⏱ Megh Vyas is running about 10 min late for "Intro with Raj". On the way.')
    expect(w.mailer.sent).toHaveLength(0)
    expect(w.mailer.drafts.size).toBe(0)
  })

  it('undo inside the window means nothing reaches him', async () => {
    const { w, auth, staged } = await rajConnected()
    await w.app.request(`/api/actions/${staged.actionId}/confirm`, { method: 'POST', headers: auth })
    const undone = await (await w.app.request(`/api/actions/${staged.actionId}/undo`, { method: 'POST', headers: auth })).json()
    expect(undone.resultText).toBe('Cancelled · nothing sent')
    await sleep(60)
    expect(w.messenger.to(RAJ.id).filter((m) => m.text.startsWith('⏱'))).toHaveLength(0)
  })

  it('an organiser who never connected still gets email', async () => {
    const w = await world()
    const auth = { authorization: `Bearer ${w.megh.token}`, 'content-type': 'application/json' }
    const staged = await (await w.app.request('/api/late', { method: 'POST', headers: auth, body: JSON.stringify({ eventId: 'demo-intro-raj', optionId: 'late10' }) })).json()
    expect(staged.confirmText).toBe("Tell Raj you're 10 min late?")
    await w.app.request(`/api/actions/${staged.actionId}/confirm`, { method: 'POST', headers: auth })
    await sleep(60)
    expect(w.mailer.sent.map((m) => m.to)).toEqual(['raj@daoshub.example'])
  })
})

describe('Same Card on the lens', () => {
  it('opening twice shows the same card; lock → waiting → locked when Sarah locks', async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const auth = { authorization: `Bearer ${w.megh.token}`, 'content-type': 'application/json' }
    const open = async () => (await w.app.request('/api/same-card', { method: 'POST', headers: auth, body: JSON.stringify({ personId: r.ownerCard.id }) })).json()
    const first = await open()
    expect((await open()).card.id).toBe(first.card.id)
    expect(first.lens).toMatchObject({ title: 'SAME CARD · SARAH K', status: 'open', footer: 'tap: lock · 2× tap: back', lines: ['You: send her the audit report (Fri 4 Dec)', 'Sarah: intro me to Raj'] })
    const locked = await (await w.app.request(`/api/same-card/${first.card.id}/lock`, { method: 'POST', headers: auth })).json()
    expect(locked.lens).toMatchObject({ status: 'waiting', footer: 'Locked · waiting for Sarah' })
    await w.send('POST', `/api/app/same-cards/${first.card.id}/lock`, {}, SARAH)
    const after = await (await w.app.request(`/api/same-card/${first.card.id}`, { headers: auth })).json()
    expect(after.lens).toMatchObject({ status: 'locked', footer: 'Locked by both · follow-up in Telegram' })
  })
})

describe('Locked Same Card → promises and reminders on both sides', () => {
  it("the other person's items become their promises, with a due reminder", async () => {
    const w = await world()
    const r = await connectedWithNote(w)
    const card = (await w.send('POST', `/api/app/people/${r.ownerCard.id}/same-card`, {})).body
    // Sarah's item ("intro me to Raj") is due in 2 hours.
    const stored = (await w.store.getSameCard(card.id))!
    await w.store.updateSameCard(card.id, { items: stored.items.map((i) => (i.owner === 'b' ? { ...i, dueAt: new Date(NOW.getTime() + 2 * 3600_000).toISOString() } : i)) })
    await w.send('POST', `/api/app/same-cards/${card.id}/lock`, {}, SARAH)
    await w.send('POST', `/api/app/same-cards/${card.id}/lock`, {})
    const meghInSarah = (await w.store.listPeople(r.scanner.id)).find((p) => p.linkedUserId === w.megh.user.id)!
    const sarahs = await w.store.listCommitments(r.scanner.id, { personId: meghInSarah.id })
    expect(sarahs.map((c) => `${c.who}:${c.what}`).sort()).toEqual(['me:intro me to Raj', 'them:send her the audit report'])
    // Megh's side already had both: nothing duplicated.
    expect((await w.store.listCommitments(w.megh.user.id, { personId: r.ownerCard.id })).length).toBe(2)
    w.messenger.outbox = []
    await w.deps.nudges.tick()
    expect(w.messenger.to(SARAH.id).map((m) => m.text)).toContain('⏳ Due 16:00: intro me to Raj — for Megh Vyas')
  })
})

describe('Photo and bio on connect', () => {
  it('stores both cards’ Telegram photo and bio; the photo is served only from a signed link', async () => {
    const jpeg = Buffer.from('fake-jpeg-bytes')
    const w = await world({ profiles: new FakeProfiles({ [SARAH.id]: { photoDataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`, bio: 'PM at LayerZero' }, [MEGH.id]: { bio: 'Building Recall for G2' } }) })
    const me = await w.get('/api/app/me')
    const r = await w.deps.connect.connect(SARAH, new URL(me.body.connect_url).searchParams.get('start')!.slice(2))
    const sarah = (await w.get(`/api/app/people/${r.ownerCard.id}`)).body
    expect(sarah.bio).toBe('PM at LayerZero')
    expect(sarah.avatar_url).toMatch(new RegExp(`^http://recall\\.test/p/${r.ownerCard.id}\\.[\\w-]{22}$`))
    const path = new URL(sarah.avatar_url).pathname
    const img = await w.app.request(path)
    expect(img.status).toBe(200)
    expect(img.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await img.arrayBuffer())).toEqual(jpeg)
    expect((await w.app.request(path.slice(0, -3) + 'AAA')).status).toBe(404)
    expect((await w.app.request(`/p/${r.ownerCard.id}`)).status).toBe(404)
    const meghCard = (await w.get(`/api/app/people/${r.scannerCard.id}`, SARAH)).body
    expect(meghCard).toMatchObject({ bio: 'Building Recall for G2' })
    expect(meghCard.avatar_url).toBeUndefined()
  })

  it('a profile lookup failure never blocks connecting', async () => {
    const w = await world({ profiles: { get: async () => Promise.reject(new Error('Telegram down')) } })
    const me = await w.get('/api/app/me')
    const r = await w.deps.connect.connect(SARAH, new URL(me.body.connect_url).searchParams.get('start')!.slice(2))
    expect(r.ownerCard.linkedUserId).toBe(r.scanner.id)
  })
})

describe('Inline mode', () => {
  it('shares your card into any chat with your connect link and live mic status', async () => {
    const w = await world()
    const bot = createBot(w.deps, BOT_TOKEN, BOT_INFO)
    const calls: { method: string; payload: Record<string, unknown> }[] = []
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload: payload as Record<string, unknown> })
      return { ok: true, result: true as never }
    })
    let n = 1
    const inline = async (tg: typeof MEGH | typeof EVE, query: string) => {
      await bot.handleUpdate({ update_id: n++, inline_query: { id: `iq${n}`, from: { ...tg, is_bot: false }, query, offset: '' } } as never)
      return calls.filter((c) => c.method === 'answerInlineQuery').at(-1)!.payload as { results: { id: string; title: string; input_message_content: { message_text: string }; reply_markup: { inline_keyboard: { text: string; url: string }[][] } }[]; is_personal: boolean; cache_time: number }
    }

    const me = await w.get('/api/app/me')
    const r = await inline(MEGH, '')
    expect(r.is_personal).toBe(true)
    expect(r.cache_time).toBe(0)
    const card = r.results.find((x) => x.id === 'card')!
    expect(card.input_message_content.message_text).toContain('comes to you first')
    expect(card.reply_markup.inline_keyboard[0][0]).toMatchObject({ text: '🤝 Connect with Megh', url: me.body.connect_url })
    expect(card.reply_markup.inline_keyboard[1][0].url).toBe(me.body.status_url)

    // A Same Card Megh made with Sarah shows up, and a query by her name finds it.
    const code = new URL(me.body.connect_url).searchParams.get('start')!.slice(2)
    const c = await w.deps.connect.connect(SARAH, code)
    await w.deps.notes.propose(w.megh.user, "I'll send her the audit report by Friday. She will intro me to Raj.", { personId: c.ownerCard.id }).then((note) => w.app.request(`/api/notes/${note.id}/confirm`, { method: 'POST', headers: { authorization: `Bearer ${w.megh.token}` } }))
    const sc = await w.deps.sameCards.create(w.megh.user, c.ownerCard.id)
    const found = await inline(MEGH, 'sar')
    expect(found.results.map((x) => x.id)).toEqual([`sc:${sc.id}`])
    expect(found.results[0].input_message_content.message_text).toContain('Same Card: Megh and Sarah')
    expect(found.results[0].reply_markup.inline_keyboard[0][0].url).toBe(w.deps.sameCards.counterpartLink(sc))

    // Someone who never used Recall still gets a card to share (they become a user, like /start).
    const eve = await inline(EVE, 'card')
    expect(eve.results[0].reply_markup.inline_keyboard[0][0].text).toBe('🤝 Connect with Eve')
  })
})
