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

export class GroqTranscriber implements Transcriber {
  constructor(private apiKey: string, private model: string, private fetchImpl: typeof fetch = fetch) {}

  async transcribe(pcm: Uint8Array): Promise<string> {
    if (pcm.length < SAMPLE_RATE * 2 * 0.3) return '' // < 300 ms: nothing useful
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(pcmToWav(pcm))], { type: 'audio/wav' }), 'audio.wav')
    form.append('model', this.model)
    form.append('response_format', 'json')
    form.append('language', 'en')
    const res = await this.fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
    })
    if (!res.ok) throw new Error(`Groq STT ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = (await res.json()) as { text?: string }
    return (data.text ?? '').trim()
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
