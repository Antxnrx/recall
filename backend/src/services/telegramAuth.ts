import { createHmac, timingSafeEqual } from 'node:crypto'
import type { TelegramIdentity } from './users.js'

/**
 * Validates Telegram Mini App initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app):
 * secret = HMAC_SHA256("WebAppData", botToken); hash = HMAC_SHA256(secret, data_check_string).
 */
export function verifyInitData(initData: string, botToken: string, opts: { maxAgeSec?: number; now?: Date } = {}): (TelegramIdentity & { photo_url?: string }) | null {
  if (!initData || !botToken) return null
  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null
  params.delete('hash')
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const expected = createHmac('sha256', secret).update(dataCheck).digest()
  const got = Buffer.from(hash, 'hex')
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null
  const authDate = Number(params.get('auth_date'))
  const now = (opts.now ?? new Date()).getTime() / 1000
  if (!authDate || now - authDate > (opts.maxAgeSec ?? 24 * 3600)) return null
  try {
    const u = JSON.parse(params.get('user') ?? 'null') as { id?: unknown; username?: string; first_name?: string; last_name?: string; photo_url?: string } | null
    if (!u || typeof u.id !== 'number') return null
    return { id: u.id, username: u.username, first_name: u.first_name, last_name: u.last_name, photo_url: u.photo_url }
  } catch {
    return null
  }
}

/** Builds signed initData (tests and local tooling). */
export function signInitData(user: TelegramIdentity, botToken: string, authDate = Math.floor(Date.now() / 1000)): string {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: 'AAE-test', user: JSON.stringify(user) })
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  params.set('hash', createHmac('sha256', secret).update(dataCheck).digest('hex'))
  return params.toString()
}
