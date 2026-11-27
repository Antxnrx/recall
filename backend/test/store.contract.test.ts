// Store contract: the same behaviour from the in-memory store (tests, demo) and
// the Supabase store (production). Supabase runs only when a project is given:
//   TEST_SUPABASE_URL=… TEST_SUPABASE_SERVICE_KEY=… npm test -- store.contract
// Use a throwaway project with migrations 000 → 002 → 003 applied: it writes rows.
import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { MemoryStore } from '../src/store/memory.js'
import { SupabaseStore } from '../src/store/supabase.js'
import type { Store } from '../src/store/types.js'

const stores: [string, () => Store][] = [['memory', () => new MemoryStore()]]
if (process.env.TEST_SUPABASE_URL && process.env.TEST_SUPABASE_SERVICE_KEY) stores.push(['supabase', () => new SupabaseStore(process.env.TEST_SUPABASE_URL!, process.env.TEST_SUPABASE_SERVICE_KEY!)])

const rnd = () => randomBytes(6).toString('base64url')
const tgId = () => 9_000_000_000 + Math.floor(Math.random() * 1_000_000_000)

describe.each(stores)('Store contract (%s)', (_name, make) => {
  const user = (s: Store, name = 'Ada') => s.createUser({ telegramId: tgId(), telegramUsername: `u_${rnd()}`, displayName: name, tz: 'Asia/Dubai', statusToken: `st_${rnd()}`, connectCode: `cc_${rnd()}` })

  it('users: lookups by telegram id, status token and connect code; update; list', async () => {
    const s = make()
    const u = await user(s)
    expect((await s.getUserByTelegramId(u.telegramId!))?.id).toBe(u.id)
    expect((await s.getUserByStatusToken(u.statusToken))?.id).toBe(u.id)
    expect((await s.getUserByConnectCode(u.connectCode))?.id).toBe(u.id)
    expect((await s.updateUser(u.id, { googleEmail: 'ada@example.com' })).googleEmail).toBe('ada@example.com')
    expect((await s.listUsers()).some((x) => x.id === u.id)).toBe(true)
  })

  it('people, linking and unlinking, memories with topics and consent, commitments by memory', async () => {
    const s = make()
    const a = await user(s, 'A')
    const b = await user(s, 'B')
    const p = await s.createPerson({ ownerUserId: a.id, displayName: 'B', roleBadge: 'Builder', connectedVia: 'qr', linkedUserId: b.id })
    expect((await s.listPeopleLinkedTo(b.id)).map((x) => x.id)).toEqual([p.id])
    const m = await s.createMemory({ ownerUserId: a.id, personId: p.id, content: 'ships in March', topics: ['audits'], consentStatus: 'pending' })
    expect((await s.getMemory(m.id))?.topics).toEqual(['audits'])
    const c1 = await s.createCommitment({ ownerUserId: a.id, personId: p.id, memoryId: m.id, who: 'me', what: 'send deck', quote: 'send the deck', status: 'open' })
    await s.createCommitment({ ownerUserId: a.id, personId: p.id, who: 'them', what: 'intro', quote: 'intro me', status: 'open' })
    expect((await s.updateMemory(m.id, { content: 'ships in April', consentStatus: 'edited', editedByName: 'B' })).editedByName).toBe('B')
    expect((await s.updateCommitment(c1.id, { status: 'done' })).status).toBe('done')
    await s.deleteCommitmentsByMemory(m.id)
    await s.deleteMemory(m.id)
    expect(await s.getMemory(m.id)).toBeUndefined()
    expect(await s.getCommitment(c1.id)).toBeUndefined()
    expect((await s.listCommitments(a.id, { personId: p.id })).map((c) => c.what)).toEqual(['intro'])
    const unlinked = await s.updatePerson(p.id, { linkedUserId: undefined, company: undefined })
    expect(unlinked.linkedUserId).toBeUndefined()
    expect(await s.listPeopleLinkedTo(b.id)).toEqual([])
  })

  it('folders by date, membership without duplicates, counts, merge delete', async () => {
    const s = make()
    const a = await user(s)
    const p = await s.createPerson({ ownerUserId: a.id, displayName: 'P', connectedVia: 'calendar' })
    const f = await s.createFolder({ ownerUserId: a.id, name: 'Mon 30 Nov', dateStart: '2026-11-30', dateEnd: '2026-11-30' })
    expect((await s.findFolderByDate(a.id, '2026-11-30'))?.id).toBe(f.id)
    expect(await s.findFolderByDate(a.id, '2026-12-01')).toBeUndefined()
    await s.addPersonToFolder(f.id, p.id)
    await s.addPersonToFolder(f.id, p.id)
    expect((await s.listFolderPeople(f.id)).map((x) => x.id)).toEqual([p.id])
    expect((await s.listFolders(a.id))[0]).toMatchObject({ id: f.id, peopleCount: 1, dateStart: '2026-11-30' })
    expect((await s.updateFolder(f.id, { name: 'Demo day' })).name).toBe('Demo day')
    await s.deleteFolder(f.id)
    expect(await s.listFolders(a.id)).toEqual([])
  })

  it('receipts survive their note being deleted (memory id cleared)', async () => {
    const s = make()
    const a = await user(s, 'A')
    const b = await user(s, 'B')
    const p = await s.createPerson({ ownerUserId: a.id, displayName: 'B', connectedVia: 'qr', linkedUserId: b.id })
    const m = await s.createMemory({ ownerUserId: a.id, personId: p.id, content: 'x', topics: [], consentStatus: 'pending' })
    const r = await s.createReceipt({ memoryId: m.id, ownerUserId: a.id, subjectUserId: b.id, status: 'sent' })
    await s.deleteMemory(m.id)
    const after = await s.updateReceipt(r.id, { status: 'deleted', memoryId: undefined })
    expect(after).toMatchObject({ status: 'deleted', memoryId: undefined })
    expect((await s.listReceiptsByOwner(a.id)).map((x) => x.id)).toEqual([r.id])
  })

  it('same cards listed for both sides; ledger appends in order', async () => {
    const s = make()
    const a = await user(s, 'A')
    const b = await user(s, 'B')
    const p = await s.createPerson({ ownerUserId: a.id, displayName: 'B', connectedVia: 'qr', linkedUserId: b.id })
    const card = await s.createSameCard({ userA: a.id, personId: p.id, userB: b.id, items: [{ owner: 'a', what: 'deck' }], status: 'proposed' })
    expect((await s.listSameCards(b.id)).map((c) => c.id)).toEqual([card.id])
    await s.appendLedger({ userId: a.id, seq: 1, ts: new Date().toISOString(), type: 't', data: {}, prevHash: '0', hash: 'h1' })
    await s.appendLedger({ userId: a.id, seq: 2, ts: new Date().toISOString(), type: 't', data: {}, prevHash: 'h1', hash: 'h2' })
    expect((await s.lastLedger(a.id))?.hash).toBe('h2')
    expect((await s.listLedger(a.id)).map((e) => e.seq)).toEqual([1, 2])
  })
})
