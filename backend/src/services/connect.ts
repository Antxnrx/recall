import type { Person, Store, User } from '../store/types.js'
import type { RecallBus } from './events.js'
import type { Ledger } from './ledger.js'
import type { Profiles } from './profiles.js'
import { ensureTelegramUser, type TelegramIdentity } from './users.js'
import type { Vault } from './vault.js'

export class ConnectError extends Error {
  constructor(message: string, readonly code: 'invalid_code' | 'self') {
    super(message)
  }
}

/** Start-parameter prefix for connect links: t.me/<bot>?start=c_<code>. */
export const CONNECT_PREFIX = 'c_'

/**
 * QR connect. Scanning someone's Recall QR and tapping Start in the bot is the
 * consent step: both people get a card in each other's vault (filed in today's
 * folder), and from then on notes about either of them go out as receipts.
 */
/** First name, letters only, lower case ("Anton 🐾" and "Anton Raj" both give "anton"). */
const firstNameKey = (name: string) => (name.split(/\s+/).find((w) => /\p{L}/u.test(w)) ?? '').replace(/[^\p{L}]/gu, '').toLowerCase()

/**
 * A card already in the vault for someone who has just connected by QR: typically the calendar
 * guest you were meeting. Only when exactly one card that isn't linked to anyone shares the first name.
 */
function sameFirstName(people: Person[], displayName: string): Person | undefined {
  const key = firstNameKey(displayName)
  if (key.length < 2) return undefined
  const candidates = people.filter((p) => !p.linkedUserId && firstNameKey(p.displayName) === key)
  return candidates.length === 1 ? candidates[0] : undefined
}

export class Connect {
  constructor(
    private store: Store,
    private vault: Vault,
    private ledger: Ledger,
    private bus: RecallBus,
    private botUsername: string,
    private profiles?: Profiles,
  ) {}

  link(user: User) {
    return `https://t.me/${this.botUsername}?start=${CONNECT_PREFIX}${user.connectCode}`
  }

  async connect(scannerTg: TelegramIdentity, code: string) {
    const owner = await this.store.getUserByConnectCode(code)
    if (!owner) throw new ConnectError('this connect code is not valid', 'invalid_code')
    const { user: scanner } = await ensureTelegramUser(this.store, scannerTg, { tz: owner.tz })
    if (scanner.id === owner.id) throw new ConnectError('that is your own code', 'self')

    const inOwner = await this.linkCard(owner, scanner)
    const inScanner = await this.linkCard(scanner, owner)
    await this.vault.fileToday(owner, inOwner.person.id)
    await this.vault.fileToday(scanner, inScanner.person.id)
    // Photo + bio from Telegram for both cards (best effort, never blocks connecting).
    const [ownerCard, scannerCard] = await Promise.all([this.enrich(inOwner.person, scanner), this.enrich(inScanner.person, owner)])
    inOwner.person = ownerCard
    inScanner.person = scannerCard
    if (inOwner.created || inScanner.created) {
      await this.ledger.append(owner.id, 'connect', { personId: inOwner.person.id, via: 'qr' })
      await this.ledger.append(scanner.id, 'connect', { personId: inScanner.person.id, via: 'qr' })
      this.bus.emit('connect.made', { ownerId: owner.id, scannerId: scanner.id })
    }
    return { owner, scanner, ownerCard: inOwner.person, scannerCard: inScanner.person, alreadyConnected: !inOwner.created && !inScanner.created }
  }

  /** Find or create `other`'s card in `owner`'s vault and link it to the other Recall user. */
  private async linkCard(owner: User, other: User): Promise<{ person: Person; created: boolean }> {
    const people = await this.store.listPeople(owner.id)
    const handle = other.telegramUsername?.toLowerCase()
    const match =
      people.find((p) => p.linkedUserId === other.id) ??
      (handle ? people.find((p) => p.telegramUsername?.toLowerCase() === handle) : undefined) ??
      (other.googleEmail ? people.find((p) => p.email?.toLowerCase() === other.googleEmail!.toLowerCase()) : undefined) ??
      sameFirstName(people, other.displayName)
    if (match) {
      if (match.linkedUserId === other.id) return { person: match, created: false }
      return { person: await this.store.updatePerson(match.id, { linkedUserId: other.id, telegramUsername: other.telegramUsername ?? match.telegramUsername }), created: true }
    }
    const person = await this.store.createPerson({
      ownerUserId: owner.id,
      displayName: other.displayName,
      telegramUsername: other.telegramUsername,
      email: other.googleEmail,
      linkedUserId: other.id,
      roleBadge: 'Other',
      connectedVia: 'qr',
    })
    return { person, created: true }
  }

  private async enrich(card: Person, who: User): Promise<Person> {
    if (!this.profiles || !who.telegramId) return card
    type Prof = { photoDataUrl?: string; bio?: string }
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<Prof>((r) => (timer = setTimeout(() => r({}), 6000)))
    const prof: Prof = await Promise.race([this.profiles.get(who.telegramId).catch((): Prof => ({})), timeout])
    clearTimeout(timer)
    const patch: Partial<Person> = {}
    if (prof.photoDataUrl) patch.photoUrl = prof.photoDataUrl
    if (prof.bio) patch.bio = prof.bio
    return Object.keys(patch).length ? this.store.updatePerson(card.id, patch) : card
  }
}
