import { GroqKeys } from './groq.js'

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
  /**
   * `hint` is only used by the fake transcriber (demo/tests). `vocabulary` is a short list of proper
   * nouns from the meeting (title, place, people) that helps the model spell them right.
   */
  transcribe(pcm: Uint8Array, hint?: string, vocabulary?: string): Promise<string>
}

/** Groq Whisper, over the shared key pool (round robin, falls through rate-limited keys). */
export class GroqTranscriber implements Transcriber {
  private groq: GroqKeys

  constructor(keys: GroqKeys | string | string[], private model: string, fetchImpl: typeof fetch = fetch) {
    this.groq = keys instanceof GroqKeys ? keys : new GroqKeys(keys, fetchImpl)
  }

  async transcribe(pcm: Uint8Array, _hint?: string, vocabulary?: string): Promise<string> {
    if (pcm.length < SAMPLE_RATE * 2 * 0.3) return '' // < 300 ms: nothing useful
    const wav = new Uint8Array(pcmToWav(pcm))
    const res = await this.groq.post('/audio/transcriptions', () => {
      const form = new FormData()
      form.append('file', new Blob([wav], { type: 'audio/wav' }), 'audio.wav')
      form.append('model', this.model)
      form.append('response_format', 'json')
      form.append('language', 'en')
      // Whisper's prompt biases spelling toward these words (it is not an instruction).
      if (vocabulary) form.append('prompt', vocabulary.slice(0, 600))
      return { body: form }
    }, 'Groq STT')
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
