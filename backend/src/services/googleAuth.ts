import type { Config } from '../config.js'
import type { Store } from '../store/types.js'
import { decrypt, encrypt, signToken, verifyToken } from './crypto.js'

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.compose',
]

interface StoredTokens {
  access_token: string
  refresh_token?: string
  expires_at: number
}

/**
 * Google OAuth in the system browser. Google blocks sign-in inside embedded
 * WebViews (403 disallowed_useragent), so the glasses app never signs in:
 * the Telegram bot hands the user a link to /oauth/google/start.
 */
export class GoogleAuth {
  constructor(private cfg: Config, private store: Store, private fetchImpl: typeof fetch = fetch) {}

  get configured() {
    return Boolean(this.cfg.google.clientId && this.cfg.google.clientSecret)
  }

  /** Link the bot sends after pairing. Signed and short-lived. */
  connectUrl(userId: string): string {
    const state = signToken({ purpose: 'google', userId }, this.cfg.linkSecret, 15 * 60)
    return `${this.cfg.publicBaseUrl}/oauth/google/start?state=${encodeURIComponent(state)}`
  }

  authorizeUrl(state: string): string | null {
    if (!verifyToken<{ purpose: string }>(state, this.cfg.linkSecret)) return null
    const q = new URLSearchParams({
      client_id: this.cfg.google.clientId ?? '',
      redirect_uri: this.cfg.google.redirectUri,
      response_type: 'code',
      scope: GOOGLE_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    })
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`
  }

  async handleCallback(code: string, state: string): Promise<{ userId: string; email?: string }> {
    const payload = verifyToken<{ purpose: string; userId: string }>(state, this.cfg.linkSecret)
    if (!payload || payload.purpose !== 'google') throw new Error('invalid or expired state')
    const tokens = await this.tokenRequest({
      code,
      client_id: this.cfg.google.clientId ?? '',
      client_secret: this.cfg.google.clientSecret ?? '',
      redirect_uri: this.cfg.google.redirectUri,
      grant_type: 'authorization_code',
    })
    const email = tokens.id_token ? decodeIdTokenEmail(tokens.id_token) : undefined
    const stored: StoredTokens = { access_token: tokens.access_token, refresh_token: tokens.refresh_token, expires_at: Date.now() + (tokens.expires_in - 60) * 1000 }
    await this.store.updateUser(payload.userId, { googleTokensEnc: encrypt(JSON.stringify(stored), this.cfg.tokenEncKey), googleEmail: email })
    return { userId: payload.userId, email }
  }

  /** Valid access token for the user, refreshing when needed. */
  accessToken = async (userId: string): Promise<string> => {
    const user = await this.store.getUser(userId)
    if (!user?.googleTokensEnc) throw new GoogleNotConnectedError()
    const t = JSON.parse(decrypt(user.googleTokensEnc, this.cfg.tokenEncKey)) as StoredTokens
    if (t.expires_at > Date.now()) return t.access_token
    if (!t.refresh_token) throw new GoogleNotConnectedError()
    const fresh = await this.tokenRequest({
      refresh_token: t.refresh_token,
      client_id: this.cfg.google.clientId ?? '',
      client_secret: this.cfg.google.clientSecret ?? '',
      grant_type: 'refresh_token',
    })
    const next: StoredTokens = { access_token: fresh.access_token, refresh_token: fresh.refresh_token ?? t.refresh_token, expires_at: Date.now() + (fresh.expires_in - 60) * 1000 }
    await this.store.updateUser(userId, { googleTokensEnc: encrypt(JSON.stringify(next), this.cfg.tokenEncKey) })
    return next.access_token
  }

  private async tokenRequest(params: Record<string, string>) {
    const res = await this.fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
    })
    if (!res.ok) throw new Error(`Google token endpoint ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string }
  }
}

export class GoogleNotConnectedError extends Error {
  constructor() {
    super('Google Calendar is not connected')
  }
}

/** The id_token comes straight from Google's token endpoint over TLS, so reading its payload is enough here. */
function decodeIdTokenEmail(idToken: string): string | undefined {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8')) as { email?: string }
    return payload.email
  } catch {
    return undefined
  }
}
