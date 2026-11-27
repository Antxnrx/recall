import type { Deps } from '../deps.js'
import type { User } from '../store/types.js'
import { ensureTelegramUser } from './users.js'
import { localDate } from './vault.js'

/** Telegram ids used by the keyless demo (Mini App: x-telegram-init-data "demo:1" / "demo:2"). */
export const DEMO_MEGH = { id: 1, first_name: 'Megh', username: 'megh_demo' }
export const DEMO_SARAH = { id: 2, first_name: 'Sarah', last_name: 'K', username: 'sarah_layerzero' }

const seeded = new WeakSet<object>()

/**
 * DEMO_MODE only. Gives the demo user a lived-in vault: six people in two
 * folders, one locked Same Card, and a second Recall user (Sarah, a guest in
 * the seeded "Design review") who is connected — so saving a note about her
 * on the lens sends a real receipt, and her notes about Megh show up in
 * "Who remembers me". Idempotent per process.
 */
export async function seedDemo(d: Deps, megh: User) {
  if (!d.cfg.demoMode || seeded.has(d.store) || megh.telegramId !== DEMO_MEGH.id) return
  seeded.add(d.store)
  if ((await d.store.listPeople(megh.id)).length) return

  const tz = megh.tz === 'UTC' ? process.env.DEMO_TZ || 'Asia/Dubai' : megh.tz
  if (megh.tz !== tz) megh = await d.store.updateUser(megh.id, { tz })
  const { user: sarah } = await ensureTelegramUser(d.store, DEMO_SARAH, { tz })
  const now = d.now()
  const days = (n: number) => new Date(now.getTime() + n * 86_400_000)
  const today = localDate(now, tz)

  const person = (p: { name: string; email?: string; company?: string; role: string; handle?: string; linked?: string; via?: 'qr' | 'calendar' | 'voice' }) =>
    d.store.createPerson({ ownerUserId: megh.id, displayName: p.name, email: p.email, company: p.company, roleBadge: p.role, telegramUsername: p.handle, linkedUserId: p.linked, connectedVia: p.via ?? 'calendar' })
  const note = (personId: string, content: string, topics: string[], status: 'private' | 'approved' | 'pending' | 'edited', owner = megh.id) =>
    d.store.createMemory({ ownerUserId: owner, personId, content, topics, consentStatus: status })
  const promise = (personId: string, memoryId: string, who: 'me' | 'them', what: string, quote: string, dueAt?: Date, owner = megh.id) =>
    d.store.createCommitment({ ownerUserId: owner, personId, memoryId, who, what, quote, dueAt: dueAt?.toISOString(), status: 'open' })

  // Today: the Daos Hub meetings (same people as the seeded calendar)
  const sarahK = await person({ name: 'Sarah K', email: 'sarah@layerzero.example', company: 'LayerZero', role: 'Protocol', handle: DEMO_SARAH.username, linked: sarah.id, via: 'qr' })
  const mira = await person({ name: 'Mira T', email: 'mira@daoshub.example', company: 'Daos Hub', role: 'Builder' })
  const raj = await person({ name: 'Raj P', email: 'raj@daoshub.example', company: 'Daos Hub', role: 'Investor' })
  const m1 = await note(sarahK.id, 'LayerZero · v2 audit window opens in March', ['audits', 'v2'], 'approved')
  await promise(sarahK.id, m1.id, 'them', 'intro to the Daos Hub accelerator', 'she will intro me to the accelerator', days(3))
  const m2 = await note(raj.id, 'Daos Hub · runs the Dubai residency, wants consumer hardware', ['residency', 'hardware'], 'private')
  await promise(raj.id, m2.id, 'me', 'send the Recall demo video', "I'll send Raj the demo video", new Date(now.getTime() + 2 * 3600_000))

  // Earlier: Token2049
  const priya = await person({ name: 'Priya S', email: 'priya@coinbase.example', company: 'Coinbase', role: 'Investor' })
  const dev = await person({ name: 'Dev A', company: 'Hyperliquid', role: 'Trader', handle: 'dev_perps' })
  const lena = await person({ name: 'Lena W', email: 'lena@okx.example', company: 'OKX', role: 'Protocol' })
  const m3 = await note(priya.id, 'Coinbase Ventures · privacy-preserving social', ['privacy', 'social'], 'private')
  await promise(priya.id, m3.id, 'me', 'share the consent-ledger write-up', "I'll share the consent ledger write-up", days(2))
  await promise(priya.id, m3.id, 'them', 'loop in the Base team', "she'll loop in the Base team")
  await note(dev.id, 'Hyperliquid · going full-time on perps', ['perps'], 'private')
  await note(lena.id, 'OKX · listings team, Dubai office', ['listings'], 'private')

  const f1 = await d.store.createFolder({ ownerUserId: megh.id, name: 'Daos Hub demo day', dateStart: today, dateEnd: today })
  for (const p of [sarahK, mira, raj]) await d.store.addPersonToFolder(f1.id, p.id)
  const f2 = await d.store.createFolder({ ownerUserId: megh.id, name: 'Token2049 Dubai', dateStart: localDate(days(-9), tz), dateEnd: localDate(days(-8), tz) })
  for (const p of [priya, dev, lena]) await d.store.addPersonToFolder(f2.id, p.id)

  // One locked Same Card (with Priya, who used the web link)
  await d.store.createSameCard({
    userA: megh.id,
    personId: priya.id,
    items: [
      { owner: 'a', what: 'share the consent-ledger write-up', dueAt: days(2).toISOString() },
      { owner: 'b', what: 'loop in the Base team' },
    ],
    lockedAAt: days(-8).toISOString(),
    lockedBAt: days(-8).toISOString(),
    status: 'locked',
    followUps: { a: 'Hi Priya, great meeting you at Token2049. As agreed: I’ll share the consent-ledger write-up by Friday, and you’ll loop in the Base team. — Megh', b: 'Hi Megh, as agreed: I’ll loop in the Base team, and you’ll send the consent-ledger write-up. — Priya' },
  })

  // Sarah's side: she connected with Megh and keeps a note about him
  const meghInSarah = await d.store.createPerson({ ownerUserId: sarah.id, displayName: 'Megh', telegramUsername: DEMO_MEGH.username, linkedUserId: megh.id, roleBadge: 'Builder', connectedVia: 'qr' })
  const sm = await d.store.createMemory({ ownerUserId: sarah.id, personId: meghInSarah.id, content: 'Building Recall for Even G2 · consent-first notes', topics: ['G2', 'consent'], consentStatus: 'approved' })
  await d.store.createCommitment({ ownerUserId: sarah.id, personId: meghInSarah.id, memoryId: sm.id, who: 'them', what: 'send the audit checklist', quote: 'he will send the audit checklist', status: 'open' })
  const sf = await d.store.createFolder({ ownerUserId: sarah.id, name: 'Daos Hub demo day', dateStart: today, dateEnd: today })
  await d.store.addPersonToFolder(sf.id, meghInSarah.id)

  await d.ledger.append(megh.id, 'connect', { personId: sarahK.id, via: 'qr' })
  await d.ledger.append(sarah.id, 'connect', { personId: meghInSarah.id, via: 'qr' })
}
