import { describe, expect, it } from 'vitest'
import { setup, sleep } from './helpers.js'

const json = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function pairViaApi(app: Awaited<ReturnType<typeof setup>>['app']) {
  const start = await (await app.request('/api/pair/start', { method: 'POST' })).json()
  expect(start.code).toMatch(/^[A-Z2-9]{6}$/)
  const before = await (await app.request('/api/pair/status', { headers: { authorization: `Bearer ${start.deviceToken}` } })).json()
  expect(before.paired).toBe(false)
  expect(await (await app.request('/demo/pending-code')).json()).toEqual({ code: start.code })
  const claim = await app.request('/demo/claim', json({ code: start.code }))
  expect(claim.status).toBe(200)
  const auth = { authorization: `Bearer ${start.deviceToken}` }
  const after = await (await app.request('/api/pair/status', { headers: auth })).json()
  expect(after).toMatchObject({ paired: true, name: 'Megh' })
  return auth
}

describe('HTTP API — golden path', () => {
  it('pair → next meeting → push 15 → undo', async () => {
    const { app, calendar } = await setup()
    const auth = await pairViaApi(app)
    const next = await (await app.request('/api/next', { headers: auth })).json()
    expect(next.meeting.event.title).toBe('Design review')

    const opts = await (await app.request(`/api/late/options?eventId=${next.meeting.event.id}`, { headers: auth })).json()
    expect(opts.options.map((o: { id: string }) => o.id)).toEqual(['push10', 'push15', 'late10'])

    const staged = await (await app.request('/api/late', { ...json({ eventId: next.meeting.event.id, optionId: 'push15' }), headers: { ...auth, 'content-type': 'application/json' } })).json()
    expect(staged.confirmText).toBe('Move "Design review" to 14:23?')
    const confirm = await (await app.request(`/api/actions/${staged.actionId}/confirm`, { method: 'POST', headers: auth })).json()
    expect(confirm).toMatchObject({ status: 'done', resultText: 'Moved → 14:23 · guests notified', undoSeconds: 5 })
    expect(calendar.notifications).toHaveLength(1)
    const undo = await (await app.request(`/api/actions/${staged.actionId}/undo`, { method: 'POST', headers: auth })).json()
    expect(undo.resultText).toBe('Undone · back to 14:08')
  })

  it('voice command → confirm card', async () => {
    const { app } = await setup()
    const auth = await pairViaApi(app)
    const res = await app.request('/api/voice?mode=command&eventId=demo-design-review&captureId=c1', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/octet-stream', 'x-demo-transcript': 'push it twenty' },
      body: new Uint8Array(3200),
    })
    const out = await res.json()
    expect(out).toMatchObject({ kind: 'confirm', confirmText: 'Move "Design review" to 14:28?' })
  })

  it('voice note → proposed lines → confirm → receipt to the connected person; ledger verifies', async () => {
    const { app } = await setup()
    const auth = await pairViaApi(app)
    // The glasses report "listening" when the wearer holds the touchpad, then send the audio.
    await app.request('/api/capture', { ...json({ state: 'listening', captureId: 'c9' }), headers: { ...auth, 'content-type': 'application/json' } })
    const res = await app.request('/api/voice?mode=note&eventId=demo-design-review&captureId=c9', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/octet-stream', 'x-demo-transcript': "Sarah from LayerZero. I'll send her the audit report by Friday." },
      body: new Uint8Array(6400),
    })
    const note = await res.json()
    expect(note.kind).toBe('note')
    expect(note.lines[0]).toBe('SAVE ABOUT SARAH K?')
    expect(note.lines).toContain('You owe: send her the audit report (Fri 4 Dec)')
    const saved = await (await app.request(`/api/notes/${note.noteId}/confirm`, { method: 'POST', headers: auth })).json()
    // Sarah is a connected Recall user in the demo seed, so she gets the receipt first.
    expect(saved).toMatchObject({ personName: 'Sarah K', receiptSent: true, resultText: 'Saved · Sarah gets a receipt' })
    const outbox = await (await app.request('/demo/outbox')).json()
    const receipt = outbox.find((m: { to: number; text: string }) => m.to === 2 && m.text.startsWith('📝 Megh saved a note about you'))
    expect(receipt.text).toContain('Megh owes you: send her the audit report')
    const ledger = await (await app.request('/api/ledger', { headers: auth })).json()
    expect(ledger.ok).toBe(true)
    expect(ledger.entries.map((e: { type: string }) => e.type)).toEqual(['device.paired', 'connect', 'capture.started', 'capture.stopped', 'note.saved', 'receipt.sent'])
  })

  it('Glass Status page + "please don\'t" → the next note is refused with 409', async () => {
    const { app } = await setup()
    const auth = await pairViaApi(app)
    const me = await (await app.request('/api/me', { headers: auth })).json()
    const token = me.statusUrl.split('/s/')[1]
    const page = await app.request(`/s/${token}`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain("Megh's Even G2 glasses")

    await app.request('/api/capture', { ...json({ state: 'listening', captureId: 'c2' }), headers: { ...auth, 'content-type': 'application/json' } })
    const st = await (await app.request(`/s/${token}/state`)).json()
    expect(st).toMatchObject({ wearer: 'Megh', state: 'listening', mode: 'wearer-only, hold-to-talk' })
    const dec = await app.request(`/s/${token}/decline`, json({ name: 'Sarah' }))
    expect((await dec.json()).declined.byName).toBe('Sarah')

    const res = await app.request('/api/voice?mode=note&captureId=c2', { method: 'POST', headers: { ...auth, 'x-demo-transcript': 'Sarah is great' }, body: new Uint8Array(3200) })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ kind: 'declined', byName: 'Sarah' })
  })

  it('Same Card link: counterpart sees the card and locks it without Telegram', async () => {
    const { app, deps } = await setup()
    const auth = await pairViaApi(app)
    const note = await (await app.request('/api/voice?mode=note&eventId=demo-design-review', { method: 'POST', headers: { ...auth, 'x-demo-transcript': "Sarah from LayerZero. I'll send her the audit report by Friday. She will intro me to Raj." }, body: new Uint8Array(3200) })).json()
    const saved = await (await app.request(`/api/notes/${note.noteId}/confirm`, { method: 'POST', headers: auth })).json()
    const created = await (await app.request('/api/same-card', { ...json({ personId: saved.personId, eventId: 'demo-design-review' }), headers: { ...auth, 'content-type': 'application/json' } })).json()
    const path = new URL(created.counterpartLink).pathname
    const page = await (await app.request(path)).text()
    expect(page).toContain('Next steps with Megh')
    expect(page).toContain('send her the audit report')
    await app.request(`/api/same-card/${created.card.id}/lock`, { method: 'POST', headers: auth })
    const lock = await (await app.request(`${path}/lock`, { method: 'POST' })).json()
    expect(lock).toEqual({ status: 'locked', lockedA: true, lockedB: true })
    expect((await deps.sameCards.get(created.card.id)).followUps?.b).toContain('Hi Megh')
    expect(await (await app.request(path)).text()).toContain('Locked by both of you')
  })

  it('late note via API is sent only after the delay', async () => {
    const { app, mailer } = await setup({ noteSendDelayMs: 40 })
    const auth = await pairViaApi(app)
    const staged = await (await app.request('/api/late', { ...json({ eventId: 'demo-intro-raj', optionId: 'late10' }), headers: { ...auth, 'content-type': 'application/json' } })).json()
    await app.request(`/api/actions/${staged.actionId}/confirm`, { method: 'POST', headers: auth })
    expect(mailer.sent).toHaveLength(0)
    await sleep(80)
    expect(mailer.sent).toHaveLength(1)
  })
})

describe('HTTP API — security', () => {
  it('rejects unpaired and unknown devices', async () => {
    const { app } = await setup()
    expect((await app.request('/api/next')).status).toBe(401)
    expect((await app.request('/api/next', { headers: { authorization: 'Bearer nope' } })).status).toBe(401)
    const start = await (await app.request('/api/pair/start', { method: 'POST' })).json()
    expect((await app.request('/api/next', { headers: { authorization: `Bearer ${start.deviceToken}` } })).status).toBe(401)
  })

  it('protects internal routes with the shared secret', async () => {
    const { app } = await setup()
    const start = await (await app.request('/api/pair/start', { method: 'POST' })).json()
    const body = json({ code: start.code, telegram: { id: 42, first_name: 'Anton' } })
    expect((await app.request('/internal/pair/claim', body)).status).toBe(403)
    const ok = await app.request('/internal/pair/claim', { ...body, headers: { ...body.headers, 'x-internal-secret': 'internal-test' } })
    expect(ok.status).toBe(200)
    const out = await ok.json()
    expect(out.googleConnectUrl).toMatch(/^http:\/\/recall\.test\/oauth\/google\/start\?state=/)
    expect(out.statusUrl).toMatch(/^http:\/\/recall\.test\/s\//)
  })

  it('rejects expired pairing codes and code reuse', async () => {
    const { app } = await setup()
    const start = await (await app.request('/api/pair/start', { method: 'POST' })).json()
    expect((await app.request('/demo/claim', json({ code: start.code }))).status).toBe(200)
    expect((await app.request('/demo/claim', json({ code: start.code }))).status).toBe(400)
    expect((await app.request('/demo/claim', json({ code: 'ZZZZZZ' }))).status).toBe(400)
  })

  it('rate-limits the public decline endpoint', async () => {
    const { app } = await setup()
    const auth = await pairViaApi(app)
    const token = (await (await app.request('/api/me', { headers: auth })).json()).statusUrl.split('/s/')[1]
    const codes: number[] = []
    for (let i = 0; i < 7; i++) codes.push((await app.request(`/s/${token}/decline`, json({ name: 'x' }))).status)
    expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true)
    expect(codes.at(-1)).toBe(429)
  })

  it('escapes user-controlled text on public pages', async () => {
    const { app, deps } = await setup()
    const start = await deps.pairing.start()
    const { user } = await deps.pairing.claim(start.code, { id: 77, first_name: '<img src=x onerror=alert(1)>' })
    const html = await (await app.request(`/s/${user.statusToken}`)).text()
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img')
  })

  it('does not expose the demo routes outside demo mode', async () => {
    const { loadConfig } = await import('../src/config.js')
    const { buildDeps } = await import('../src/deps.js')
    const { createApp } = await import('../src/app.js')
    const { MemoryStore } = await import('../src/store/memory.js')
    const cfg = loadConfig({ TOKEN_ENC_KEY: 'a'.repeat(64), LINK_SECRET: 's', INTERNAL_SECRET: 'i' })
    const app = createApp(await buildDeps(cfg, { store: new MemoryStore() }))
    expect((await app.request('/demo/claim', json({ code: 'X' }))).status).toBe(404)
    expect((await app.request('/demo/pending-code')).status).toBe(404)
    expect((await app.request('/oauth/google/start?state=x')).status).toBe(503)
  })

  it('refuses to start in production without secrets', async () => {
    const { loadConfig } = await import('../src/config.js')
    expect(() => loadConfig({})).toThrow(/TOKEN_ENC_KEY/)
    expect(() => loadConfig({ TOKEN_ENC_KEY: 'a'.repeat(64) })).toThrow(/LINK_SECRET/)
  })
})
