import { describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { decrypt, encrypt, pairingCode, signToken, verifyToken } from '../src/services/crypto.js'
import { Ledger, verifyChain } from '../src/services/ledger.js'
import { MemoryStore } from '../src/store/memory.js'
import { formatTime, parseMinutes, parseWhen } from '../src/services/timeparse.js'
import { GroqInterpreter, RulesInterpreter } from '../src/services/interpreter.js'
import { GroqKeys } from '../src/providers/groq.js'
import { validateCommitments } from '../src/services/notes.js'
import { fitBytes, utf8Len } from '../src/services/text.js'
import { GroqTranscriber, SAMPLE_RATE, pcmToWav } from '../src/providers/stt.js'
import { buildRawMessage } from '../src/providers/mail.js'

describe('crypto', () => {
  it('encrypts and decrypts with AES-256-GCM, and rejects tampering', () => {
    const key = randomBytes(32)
    const blob = encrypt('{"access_token":"x"}', key)
    expect(decrypt(blob, key)).toBe('{"access_token":"x"}')
    const bad = Buffer.from(blob, 'base64url')
    bad[bad.length - 1] ^= 1
    expect(() => decrypt(bad.toString('base64url'), key)).toThrow()
    expect(() => decrypt(blob, randomBytes(32))).toThrow()
  })

  it('signs tokens and rejects forged or expired ones', () => {
    const t = signToken({ cardId: 'c1' }, 'secret', 60)
    expect(verifyToken<{ cardId: string }>(t, 'secret')?.cardId).toBe('c1')
    expect(verifyToken(t, 'other-secret')).toBeNull()
    const [data, mac] = t.split('.')
    const forged = Buffer.from(JSON.stringify({ cardId: 'c2', exp: 9e9 })).toString('base64url')
    expect(verifyToken(`${forged}.${mac}`, 'secret')).toBeNull()
    expect(verifyToken(`${data}.`, 'secret')).toBeNull()
    const expired = signToken({ a: 1, exp: Math.floor(Date.now() / 1000) - 5 }, 'secret')
    expect(verifyToken(expired, 'secret')).toBeNull()
  })

  it('pairing codes avoid look-alike characters', () => {
    for (let i = 0; i < 200; i++) expect(pairingCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/)
  })
})

describe('consent ledger', () => {
  it('builds a verifiable hash chain and detects tampering', async () => {
    const store = new MemoryStore()
    const ledger = new Ledger(store)
    await Promise.all(Array.from({ length: 20 }, (_, i) => ledger.append('u1', 'capture.started', { i })))
    const entries = await ledger.list('u1')
    expect(entries.map((e) => e.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(verifyChain(entries).ok).toBe(true)
    const tampered = entries.map((e) => ({ ...e }))
    tampered[7].data = { i: 999 }
    expect(verifyChain(tampered)).toEqual({ ok: false, brokenAt: 8 })
    expect(verifyChain(entries.filter((e) => e.seq !== 5)).ok).toBe(false)
  })
})

describe('time parsing', () => {
  it('parses spoken minutes', () => {
    expect(parseMinutes('push it fifteen')).toBe(15)
    expect(parseMinutes('give me 20 minutes')).toBe(20)
    expect(parseMinutes('half an hour later')).toBe(30)
    expect(parseMinutes('twenty five')).toBe(25)
    expect(parseMinutes('no number')).toBeUndefined()
  })

  it('resolves times in the user timezone', () => {
    const ref = new Date('2026-11-30T10:00:00Z') // Mon 14:00 Dubai
    const t = parseWhen('tomorrow at 10am', ref, 'Asia/Dubai')!
    expect(t.toISOString()).toBe('2026-12-01T06:00:00.000Z')
    expect(formatTime(t, 'Asia/Dubai')).toBe('10:00')
    expect(formatTime(t, 'Asia/Kolkata')).toBe('11:30')
  })
})

describe('rules interpreter', () => {
  const r = new RulesInterpreter()
  it.each([
    ['push it fifteen', 'push', 15],
    ['push the meeting by 10 minutes', 'push', 10],
    ["tell them I'm running ten late", 'late_note', 10],
    ["I'll be late", 'late_note', 10],
    ['move it to tomorrow at ten', 'move_to', null],
    ['what is the weather', 'unknown', null],
  ])('"%s" → %s', async (text, intent, minutes) => {
    const out = await r.command(text)
    expect(out.intent).toBe(intent)
    if (minutes !== null) expect(out.minutes).toBe(minutes)
  })

  it('extracts commitments from the wearer\'s own words with quotes', async () => {
    const text = "Sarah from LayerZero. They ship in March. I'll send her the audit report by Friday. She will intro me to Raj."
    const out = await r.note(text, { attendees: ['Sarah K', 'Mira T'] })
    expect(out.person).toBe('Sarah K')
    expect(out.company).toBe('LayerZero')
    expect(out.commitments).toEqual([
      expect.objectContaining({ who: 'me', what: 'send her the audit report', due_text: 'Friday' }),
      expect.objectContaining({ who: 'them', what: 'intro me to Raj' }),
    ])
    expect(validateCommitments(text, out.commitments).dropped).toBe(0)
  })
})

describe('quote validation', () => {
  it('drops commitments whose quote is not in the transcript', () => {
    const transcript = "I'll send the deck by Friday."
    const { kept, dropped } = validateCommitments(transcript, [
      { who: 'me', what: 'send the deck', due_text: 'Friday', quote: "I'll send the deck by Friday" },
      { who: 'them', what: 'pay the invoice', due_text: null, quote: 'She will pay the invoice' },
      { who: 'me', what: 'x', due_text: null, quote: 'I' },
    ])
    expect(kept).toHaveLength(1)
    expect(dropped).toBe(2)
  })
})

describe('display + encoding helpers', () => {
  it('fits text into the 63-byte list limit without splitting characters', () => {
    const long = 'Push 15 → 15:15 (hits Intro with Raj from Daos Hub on floor 52)'
    const out = fitBytes(long)
    expect(utf8Len(out)).toBeLessThanOrEqual(63)
    expect(out.endsWith('…')).toBe(true)
    expect(fitBytes('short')).toBe('short')
  })

  it('wraps PCM in a valid WAV header', () => {
    const wav = pcmToWav(new Uint8Array(32000))
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE')
    expect(wav.readUInt32LE(24)).toBe(16000)
    expect(wav.readUInt32LE(40)).toBe(32000)
    expect(wav.length).toBe(32044)
  })

  it('builds Gmail raw messages without header injection', () => {
    const raw = Buffer.from(buildRawMessage('a@b.c\r\nBcc: evil@x.y', 'Hi\r\nBcc: x', 'body'), 'base64url').toString()
    expect(raw).not.toMatch(/\r\nBcc:/)
  })
})

describe('GroqTranscriber key rotation', () => {
  const pcm = new Uint8Array(SAMPLE_RATE * 2) // 1 s of silence
  const fakeFetch = (status: (key: string) => number, seen: string[]) =>
    (async (_url: unknown, init?: RequestInit) => {
      const key = String((init?.headers as Record<string, string>).Authorization).replace('Bearer ', '')
      seen.push(key)
      const s = status(key)
      return new Response(s === 200 ? JSON.stringify({ text: ` ${key} ` }) : 'nope', { status: s })
    }) as typeof fetch

  it('uses the keys round robin, one per call', async () => {
    const seen: string[] = []
    const t = new GroqTranscriber(['a', 'b', 'c'], 'm', fakeFetch(() => 200, seen))
    const out = [await t.transcribe(pcm), await t.transcribe(pcm), await t.transcribe(pcm), await t.transcribe(pcm)]
    expect(out).toEqual(['a', 'b', 'c', 'a'])
  })

  it('falls through a rate-limited or rejected key to the next one', async () => {
    const seen: string[] = []
    const t = new GroqTranscriber(['a', 'b', 'c'], 'm', fakeFetch((k) => (k === 'a' ? 429 : k === 'b' ? 401 : 200), seen))
    expect(await t.transcribe(pcm)).toBe('c')
    expect(seen).toEqual(['a', 'b', 'c'])
  })

  it('throws after every key fails, and does not retry a bad request', async () => {
    const seen: string[] = []
    await expect(new GroqTranscriber(['a', 'b'], 'm', fakeFetch(() => 429, seen)).transcribe(pcm)).rejects.toThrow(/429/)
    expect(seen).toEqual(['a', 'b'])
    const seen2: string[] = []
    await expect(new GroqTranscriber(['a', 'b'], 'm', fakeFetch(() => 400, seen2)).transcribe(pcm)).rejects.toThrow(/400/)
    expect(seen2).toEqual(['a'])
  })
})

describe('GroqInterpreter', () => {
  const chat = (content: string, status = 200) =>
    (async () => new Response(status === 200 ? JSON.stringify({ choices: [{ message: { content } }] }) : 'err', { status })) as unknown as typeof fetch
  const ctx = { attendees: ['Sarah K'] }

  it('returns the model output when it matches the schema', async () => {
    const t = new GroqInterpreter(new GroqKeys(['k'], chat(JSON.stringify({ intent: 'push', minutes: 15, target_time_text: null, confidence: 0.9 }))), 'm')
    expect(await t.command('push it by a quarter of an hour', ctx)).toEqual({ intent: 'push', minutes: 15, target_time_text: null, confidence: 0.9 })
  })

  it('falls back to the rules on a schema mismatch, invalid JSON or an API error', async () => {
    const rules = await new RulesInterpreter().command('push 10', ctx)
    for (const f of [chat(JSON.stringify({ intent: 'dance' })), chat('not json'), chat('', 500)]) {
      expect(await new GroqInterpreter(new GroqKeys(['k'], f), 'm').command('push 10', ctx)).toEqual(rules)
    }
  })

  it('sends a strict JSON schema request to the chat endpoint', async () => {
    let seen: { url: string; body: any } | undefined
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, body: JSON.parse(String(init.body)) }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ message: 'hi' }) } }] }))
    }) as unknown as typeof fetch
    expect(await new GroqInterpreter(new GroqKeys(['k'], f), 'openai/gpt-oss-120b').followUp({ fromName: 'A', toName: 'B', mine: [], theirs: [] })).toBe('hi')
    expect(seen!.url).toMatch(/\/chat\/completions$/)
    expect(seen!.body.model).toBe('openai/gpt-oss-120b')
    expect(seen!.body.response_format.json_schema.strict).toBe(true)
  })
})

describe('GroqTranscriber vocabulary', () => {
  it('sends the meeting vocabulary as the Whisper prompt, and none when absent', async () => {
    const prompts: (string | null)[] = []
    const f = (async (_u: string, init: RequestInit) => {
      prompts.push((init.body as FormData).get('prompt') as string | null)
      return new Response(JSON.stringify({ text: 'ok' }))
    }) as unknown as typeof fetch
    const t = new GroqTranscriber(['k'], 'm', f)
    const pcm = new Uint8Array(SAMPLE_RATE * 2)
    await t.transcribe(pcm, undefined, 'Sync with Anton, Daos Hub, Floor 51, Anton Raj')
    await t.transcribe(pcm)
    expect(prompts).toEqual(['Sync with Anton, Daos Hub, Floor 51, Anton Raj', null])
  })
})
