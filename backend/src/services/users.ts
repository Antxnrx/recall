import type { Store, User } from '../store/types.js'
import { randomToken } from './crypto.js'

export interface TelegramIdentity {
  id: number
  username?: string
  first_name?: string
  last_name?: string
}

export const displayNameOf = (tg: TelegramIdentity) => [tg.first_name, tg.last_name].filter(Boolean).join(' ').trim() || tg.username || `user${tg.id}`

/**
 * One Recall user per Telegram account. Anyone who starts the bot, opens the
 * Mini App or scans a QR becomes a user (glasses are optional): that is what
 * lets them receive receipts and see who remembers them.
 */
export async function ensureTelegramUser(store: Store, tg: TelegramIdentity, defaults: { tz?: string } = {}): Promise<{ user: User; created: boolean }> {
  const existing = await store.getUserByTelegramId(tg.id)
  const displayName = displayNameOf(tg)
  if (existing) {
    const patch: Partial<User> = {}
    if (tg.username && tg.username !== existing.telegramUsername) patch.telegramUsername = tg.username
    if (displayName !== existing.displayName && (tg.first_name || tg.last_name)) patch.displayName = displayName
    return { user: Object.keys(patch).length ? await store.updateUser(existing.id, patch) : existing, created: false }
  }
  const user = await store.createUser({
    telegramId: tg.id,
    telegramUsername: tg.username,
    displayName,
    tz: defaults.tz ?? 'UTC',
    statusToken: randomToken(18),
    connectCode: randomToken(9),
  })
  return { user, created: true }
}
