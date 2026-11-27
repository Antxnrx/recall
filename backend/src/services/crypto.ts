import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}

/** Pairing code: 6 chars from an alphabet without look-alikes (0/O, 1/I/L). */
export function pairingCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(6)
  let out = ''
  for (const b of bytes) out += alphabet[b % alphabet.length]
  return out
}

/** AES-256-GCM. Output: base64url(iv | tag | ciphertext). */
export function encrypt(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64url')
}

export function decrypt(blob: string, key: Buffer): string {
  const raw = Buffer.from(blob, 'base64url')
  const iv = raw.subarray(0, 12)
  const tag = raw.subarray(12, 28)
  const ct = raw.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
}

/** Compact signed token: base64url(json).base64url(hmac). Rejects expired payloads. */
export function signToken(payload: Record<string, unknown>, secret: string, ttlSeconds?: number): string {
  const body = { ...payload, ...(ttlSeconds ? { exp: Math.floor(Date.now() / 1000) + ttlSeconds } : {}) }
  const data = Buffer.from(JSON.stringify(body)).toString('base64url')
  const mac = createHmac('sha256', secret).update(data).digest('base64url')
  return `${data}.${mac}`
}

export function verifyToken<T extends Record<string, unknown>>(token: string, secret: string): T | null {
  const [data, mac] = token.split('.')
  if (!data || !mac) return null
  const expected = createHmac('sha256', secret).update(data).digest()
  const given = Buffer.from(mac, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T & { exp?: number }
    if (typeof body.exp === 'number' && body.exp < Math.floor(Date.now() / 1000)) return null
    return body
  } catch {
    return null
  }
}

/** Stable, unguessable id for a public resource: "<id>.<mac>" (no expiry). */
export function signId(id: string, secret: string, purpose: string): string {
  return `${id}.${createHmac('sha256', secret).update(`${purpose}:${id}`).digest('base64url').slice(0, 22)}`
}

export function verifySignedId(signed: string, secret: string, purpose: string): string | null {
  const i = signed.lastIndexOf('.')
  if (i <= 0) return null
  const id = signed.slice(0, i)
  const a = Buffer.from(signed)
  const b = Buffer.from(signId(id, secret, purpose))
  return a.length === b.length && timingSafeEqual(a, b) ? id : null
}
