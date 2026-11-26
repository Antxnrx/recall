import { describe, expect, it } from 'vitest'
import { verifyChain } from '../src/services/ledger.js'
import { pairedUser, setup } from './helpers.js'

const NOTE = "Sarah from LayerZero. They ship in March. I'll send her the audit report by Friday. She will intro me to Raj."

describe('notes (wearer-only, quote-backed)', () => {
  it('proposes a note, saves it on confirm, and emits note.saved for the receipt', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const events: unknown[] = []
    deps.bus.on('note.saved', (e) => events.push(e))
    const note = await deps.notes.propose(user, NOTE, { captureId: 'cap1', eventId: 'demo-design-review' })
    expect(note.personName).toBe('Sarah K')
    expect(note.personEmail).toBe('sarah@layerzero.example')
    expect(note.commitments.map((c) => [c.who, c.what])).toEqual([
      ['me', 'send her the audit report'],
      ['them', 'intro me to Raj'],
    ])
    expect(note.commitments[0].dueAt).toBeDefined()
    expect(deps.notes.lensLines(note, user.tz)[0]).toBe('SAVE ABOUT SARAH K?')
    // Nothing stored before confirm
    expect(await deps.store.listPeople(user.id)).toHaveLength(0)

    const saved = await deps.notes.confirm(user, note.id)
    expect(saved.person.displayName).toBe('Sarah K')
    expect(saved.memory.consentStatus).toBe('private') // Sarah hasn't connected, so it stays private
    expect(await deps.store.listCommitments(user.id, { personId: saved.person.id })).toHaveLength(2)
    expect(events).toHaveLength(1)
    await expect(deps.notes.confirm(user, note.id)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('marks notes about a connected (linked) person as pending, for an Ask-to-Remember receipt', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const { user: sarahUser } = await pairedUser(deps, 'Sarah K', 2)
    await deps.store.createPerson({ ownerUserId: user.id, displayName: 'Sarah K', email: 'sarah@layerzero.example', linkedUserId: sarahUser.id, connectedVia: 'qr' })
    const note = await deps.notes.propose(user, NOTE, { eventId: 'demo-design-review' })
    const saved = await deps.notes.confirm(user, note.id)
    expect(saved.memory.consentStatus).toBe('pending')
  })
})

describe('Glass Status (the person across the table)', () => {
  it('shows live capture state and blocks notes after "please don\'t"', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const seen: string[] = []
    deps.glass.subscribe(user, (v) => seen.push(v.state))

    await deps.glass.setState(user, 'listening', 'cap1')
    expect((await deps.glass.view(user.statusToken))?.state).toBe('listening')
    const view = await deps.glass.decline(user.statusToken, 'Sarah')
    expect(view?.declined?.byName).toBe('Sarah')
    await expect(deps.notes.propose(user, NOTE, { captureId: 'cap1' })).rejects.toMatchObject({ code: 'declined' })
    expect(deps.glass.takePending(user.id)).toEqual([{ byName: 'Sarah', at: expect.any(String) }])
    expect(deps.glass.takePending(user.id)).toEqual([]) // delivered once
    await deps.glass.setState(user, 'off', 'cap1')
    expect(seen).toEqual(['listening', 'listening', 'off'])

    const ledger = await deps.ledger.list(user.id)
    expect(ledger.map((e) => e.type)).toEqual(['device.paired', 'capture.started', 'capture.declined', 'capture.stopped'])
    expect(verifyChain(ledger).ok).toBe(true)
    expect(JSON.stringify(ledger)).not.toContain('audit report') // ledger never holds note content
  })

  it('a decline also blocks confirming a note proposed just before it', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const note = await deps.notes.propose(user, NOTE, { captureId: 'cap2', eventId: 'demo-design-review' })
    await deps.glass.decline(user.statusToken, '<script>Sarah</script>')
    await expect(deps.notes.confirm(user, note.id)).rejects.toMatchObject({ code: 'declined' })
    expect(await deps.store.listPeople(user.id)).toHaveLength(0)
    expect(deps.glass.takePending(user.id)[0].byName).toBe('scriptSarahscript') // sanitized
  })

  it('declines expire after 2 minutes', async () => {
    let t = new Date('2026-11-30T10:00:00Z')
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const glass = new (deps.glass.constructor as typeof import('../src/services/glass.js').Glass)(deps.store, deps.ledger, deps.bus, () => t)
    await glass.decline(user.statusToken, 'Sarah')
    expect(glass.isDeclined(user.id, 'any')).toBe(true)
    t = new Date(t.getTime() + 121_000)
    expect(glass.isDeclined(user.id, 'any')).toBe(false)
  })
})

describe('Same Card', () => {
  it('builds a shared card, locks on both sides, and drafts follow-ups', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const note = await deps.notes.propose(user, NOTE, { eventId: 'demo-design-review' })
    const { person } = await deps.notes.confirm(user, note.id)
    const locked: unknown[] = []
    deps.bus.on('samecard.locked', (e) => locked.push(e))

    const card = await deps.sameCards.create(user, person.id, 'demo-design-review')
    expect(card.items).toEqual([
      expect.objectContaining({ owner: 'a', what: 'send her the audit report' }),
      expect.objectContaining({ owner: 'b', what: 'intro me to Raj' }),
    ])
    const link = deps.sameCards.counterpartLink(card)
    const token = link.split('/l/')[1]
    expect(deps.sameCards.resolveLink(token)?.cardId).toBe(card.id)
    expect(deps.sameCards.resolveLink(token.slice(0, -2) + 'xx')).toBeNull()

    await deps.sameCards.lock(card.id, 'a', { userId: user.id })
    expect(locked).toHaveLength(0)
    const done = await deps.sameCards.lock(card.id, 'b')
    expect(done.status).toBe('locked')
    expect(done.followUps?.a).toContain('Hi Sarah')
    expect(done.followUps?.b).toContain('Hi Megh')
    expect(locked).toHaveLength(1)
  })

  it('only the creator can lock side A', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const { user: eve } = await pairedUser(deps, 'Eve Other', 3)
    const note = await deps.notes.propose(user, NOTE, { eventId: 'demo-design-review' })
    const { person } = await deps.notes.confirm(user, note.id)
    const card = await deps.sameCards.create(user, person.id)
    await expect(deps.sameCards.lock(card.id, 'a', { userId: eve.id })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(deps.sameCards.create(eve, person.id)).rejects.toMatchObject({ code: 'not_found' })
  })
})
