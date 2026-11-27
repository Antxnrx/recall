import type { Device, Store, User } from '../store/types.js'
import { pairingCode, randomToken, sha256Hex } from './crypto.js'
import type { RecallBus } from './events.js'
import type { GoogleAuth } from './googleAuth.js'
import type { Ledger } from './ledger.js'

export class PairingError extends Error {
  constructor(message: string, readonly code: 'invalid_code' | 'expired' | 'unauthorized') {
    super(message)
  }
}

export interface TelegramIdentity {
  id: number
  username?: string
  first_name?: string
  last_name?: string
}

const PAIRING_TTL_MS = 10 * 60_000

/**
 * Glasses ↔ Telegram pairing. The glasses show a code; the user sends
 * `/pair CODE` to the bot; the bot calls claim(). The device then holds only a
 * random bearer token (stored hashed).
 */
export class Pairing {
  /** Most recent unclaimed code (demo tooling only; never exposed outside DEMO_MODE). */
  lastIssuedCode?: string

  constructor(private store: Store, private google: GoogleAuth, private ledger: Ledger, private bus: RecallBus, private now: () => Date = () => new Date()) {}

  async start(): Promise<{ code: string; deviceToken: string; expiresAt: string }> {
    const deviceToken = randomToken(32)
    let code = pairingCode()
    while (await this.store.getDeviceByPairingCode(code)) code = pairingCode()
    const expiresAt = new Date(this.now().getTime() + PAIRING_TTL_MS).toISOString()
    await this.store.createDevice({ tokenHash: sha256Hex(deviceToken), pairingCode: code, pairingExpiresAt: expiresAt })
    this.lastIssuedCode = code
    return { code, deviceToken, expiresAt }
  }

  async deviceFromToken(token: string | undefined): Promise<Device | undefined> {
    if (!token) return undefined
    return this.store.getDeviceByTokenHash(sha256Hex(token))
  }

  async claim(code: string, tg: TelegramIdentity): Promise<{ user: User; googleConnectUrl: string }> {
    const device = await this.store.getDeviceByPairingCode(code.trim().toUpperCase())
    if (!device) throw new PairingError('unknown code', 'invalid_code')
    if (device.pairingExpiresAt && new Date(device.pairingExpiresAt) < this.now()) throw new PairingError('code expired', 'expired')
    let user = await this.store.getUserByTelegramId(tg.id)
    const displayName = [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username || `user${tg.id}`
    if (!user) {
      user = await this.store.createUser({ telegramId: tg.id, telegramUsername: tg.username, displayName, tz: 'UTC', statusToken: randomToken(18) })
    }
    await this.store.updateDevice(device.id, { userId: user.id, pairedAt: this.now().toISOString(), pairingCode: undefined, pairingExpiresAt: undefined })
    if (this.lastIssuedCode === device.pairingCode) this.lastIssuedCode = undefined
    await this.ledger.append(user.id, 'device.paired', { deviceId: device.id })
    const googleConnectUrl = this.google.connectUrl(user.id)
    this.bus.emit('pairing.claimed', { userId: user.id, telegramId: tg.id, googleConnectUrl })
    return { user, googleConnectUrl }
  }
}
