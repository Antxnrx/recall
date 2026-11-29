export const SAMPLE_RATE = 16000

/** Wrap raw PCM s16le mono 16 kHz in a 44-byte RIFF/WAVE header. */
export function pcmToWav(pcm: Uint8Array): Buffer {
  const out = Buffer.alloc(44 + pcm.length)
  out.write('RIFF', 0, 'ascii')
  out.writeUInt32LE(36 + pcm.length, 4)
  out.write('WAVE', 8, 'ascii')
  out.write('fmt ', 12, 'ascii')
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20) // PCM
  out.writeUInt16LE(1, 22) // mono
  out.writeUInt32LE(SAMPLE_RATE, 24)
  out.writeUInt32LE(SAMPLE_RATE * 2, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36, 'ascii')
  out.writeUInt32LE(pcm.length, 40)
  Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).copy(out, 44)
  return out
}

export interface Transcriber {
  /** `hint` is only used by the fake transcriber (demo/tests). */
  transcribe(pcm: Uint8Array, hint?: string): Promise<string>
}

/** Statuses where another key may succeed: rate limit, bad/revoked key, Groq-side failure. */
const TRY_NEXT_KEY = new Set([401, 403, 429, 500, 502, 503, 504])

/**
 * Groq Whisper. With several keys, calls go round robin (one key per call), and a call that hits a
 * rate limit, a rejected key or a Groq-side error is retried once on each of the other keys.
 */
export class GroqTranscriber implements Transcriber {
  private keys: string[]
  private next = 0

  constructor(apiKeys: string | string[], private model: string, private fetchImpl: typeof fetch = fetch) {
    this.keys = (Array.isArray(apiKeys) ? apiKeys : [apiKeys]).map((k) => k.trim()).filter(Boolean)
    if (this.keys.length === 0) throw new Error('GroqTranscriber needs at least one API key')
  }

  async transcribe(pcm: Uint8Array): Promise<string> {
    if (pcm.length < SAMPLE_RATE * 2 * 0.3) return '' // < 300 ms: nothing useful
    const wav = new Uint8Array(pcmToWav(pcm))
    const start = this.next
    this.next = (this.next + 1) % this.keys.length
    let lastError = ''
    for (let i = 0; i < this.keys.length; i++) {
      const slot = (start + i) % this.keys.length
      const form = new FormData()
      form.append('file', new Blob([wav], { type: 'audio/wav' }), 'audio.wav')
      form.append('model', this.model)
      form.append('response_format', 'json')
      form.append('language', 'en')
      const res = await this.fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.keys[slot]}` },
        body: form,
      })
      if (res.ok) {
        const data = (await res.json()) as { text?: string }
        return (data.text ?? '').trim()
      }
      lastError = `Groq STT ${res.status} (key ${slot + 1}/${this.keys.length}): ${(await res.text()).slice(0, 200)}`
      if (!TRY_NEXT_KEY.has(res.status)) break
      if (i < this.keys.length - 1) console.warn(`${lastError}; trying the next key`)
    }
    throw new Error(lastError)
  }
}

/** Demo/test transcriber: returns the provided hint, or a scripted line. */
export class FakeTranscriber implements Transcriber {
  constructor(private script: string[] = []) {}
  async transcribe(_pcm: Uint8Array, hint?: string) {
    if (hint) return hint
    return this.script.shift() ?? ''
  }
}
