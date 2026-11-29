/** Statuses where another key may succeed: rate limit, bad/revoked key, Groq-side failure. */
const TRY_NEXT_KEY = new Set([401, 403, 429, 500, 502, 503, 504])

const BASE = 'https://api.groq.com/openai/v1'

/**
 * One or more Groq API keys shared by speech-to-text and the interpreter. Calls go round robin (one
 * key per call), and a call that hits a rate limit, a rejected key or a Groq-side error is retried
 * once on each of the other keys. Any other status (e.g. 400) is returned to the caller as is.
 */
export class GroqKeys {
  readonly keys: string[]
  private next = 0

  constructor(apiKeys: string | string[], private fetchImpl: typeof fetch = fetch) {
    this.keys = (Array.isArray(apiKeys) ? apiKeys : [apiKeys]).map((k) => k.trim()).filter(Boolean)
    if (this.keys.length === 0) throw new Error('Groq needs at least one API key')
  }

  /** POST to a Groq endpoint. `body` is called per attempt (a FormData body cannot be reused). */
  async post(path: string, body: () => { body: BodyInit; contentType?: string }, label = 'Groq'): Promise<Response> {
    const start = this.next
    this.next = (this.next + 1) % this.keys.length
    let last: Response | undefined
    for (let i = 0; i < this.keys.length; i++) {
      const slot = (start + i) % this.keys.length
      const b = body()
      const res = await this.fetchImpl(`${BASE}${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.keys[slot]}`, ...(b.contentType ? { 'Content-Type': b.contentType } : {}) },
        body: b.body,
      })
      if (res.ok || !TRY_NEXT_KEY.has(res.status)) return res
      last = res
      if (i < this.keys.length - 1) console.warn(`${label} ${res.status} on key ${slot + 1}/${this.keys.length}; trying the next key`)
    }
    return last!
  }
}
