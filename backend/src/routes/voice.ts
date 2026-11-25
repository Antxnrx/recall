import { Hono } from 'hono'
import Groq from 'groq-sdk'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'
import { classifyPerson } from '../lib/claude.js'

const voice = new Hono()
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

voice.use('*', telegramAuth)

// In-memory transcript accumulation per user session (fine for hackathon scope)
const sessions = new Map<string, string>()

function pcmToWav(pcmBuffer: Buffer, sampleRate = 16000, channels = 1, bitDepth = 16): Buffer {
  const dataSize = pcmBuffer.length
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + dataSize, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * channels * (bitDepth / 8), 28)
  header.writeUInt16LE(channels * (bitDepth / 8), 32)
  header.writeUInt16LE(bitDepth, 34)
  header.write('data', 36)
  header.writeUInt32LE(dataSize, 40)
  return Buffer.concat([header, pcmBuffer])
}

// POST /api/voice/chunk
// Receives a base64-encoded PCM chunk from the G2, runs Groq Whisper,
// returns the incremental transcript and a short live snippet.
voice.post('/chunk', async (c) => {
  const userId = c.get('userId')
  const { audio, sample_rate = 16000 } = await c.req.json<{
    audio: string
    sample_rate?: number
  }>()

  if (!audio) return c.json({ transcript: '', snippet: null })

  try {
    const pcmBuffer = Buffer.from(audio, 'base64')
    const wavBuffer = pcmToWav(pcmBuffer, sample_rate)
    const wavFile = new File([wavBuffer.buffer.slice(wavBuffer.byteOffset, wavBuffer.byteOffset + wavBuffer.byteLength) as ArrayBuffer], 'audio.wav', { type: 'audio/wav' })

    const result = await groq.audio.transcriptions.create({
      file: wavFile,
      model: 'whisper-large-v3-turbo',
      response_format: 'json',
    })

    const chunk = result.text?.trim() ?? ''
    if (!chunk) return c.json({ transcript: sessions.get(userId) ?? '', snippet: null })

    const accumulated = ((sessions.get(userId) ?? '') + ' ' + chunk).trim()
    sessions.set(userId, accumulated)

    const snippet = chunk.length > 60 ? chunk.slice(0, 57) + '…' : chunk
    return c.json({ transcript: accumulated, snippet })
  } catch (e: any) {
    console.error('Voice chunk error:', e?.message)
    return c.json({ transcript: sessions.get(userId) ?? '', snippet: null })
  }
})

// POST /api/voice/finalize
// Takes the full accumulated transcript, extracts person info via LLaMA,
// upserts person + memory in DB, assigns to zone, adds to today's folder.
voice.post('/finalize', async (c) => {
  const userId = c.get('userId')
  const { transcript, zone_index } = await c.req.json<{
    transcript: string
    zone_index: number
  }>()

  sessions.delete(userId)

  if (!transcript?.trim()) {
    return c.json({ error: 'Empty transcript' }, 422)
  }

  const extraction = await extractPersonFromTranscript(transcript)
  if (!extraction?.name) {
    return c.json({ error: 'Could not identify person from transcript' }, 422)
  }

  const { role, topics } = await classifyPerson({
    name: extraction.name,
    bio: [extraction.company ? `Works at ${extraction.company}.` : '', transcript].join(' ').trim(),
  })

  const { data: person, error: personErr } = await supabase
    .from('people')
    .upsert(
      {
        user_id: userId,
        name: extraction.name,
        role_badge: role,
        topics: [...new Set([...(extraction.topics ?? []), ...topics])].slice(0, 4),
        level: 1,
        message_count: 0,
        mutual_groups: [],
      },
      { onConflict: 'user_id,name' }
    )
    .select()
    .single()

  if (personErr || !person) return c.json({ error: personErr?.message ?? 'Person upsert failed' }, 500)

  const { data: memory } = await supabase
    .from('memories')
    .insert({
      person_id: person.id,
      content: transcript.trim().slice(0, 300),
      source: 'voice',
      captured_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (typeof zone_index === 'number' && zone_index >= 0) {
    await supabase
      .from('zone_assignments')
      .upsert(
        { user_id: userId, zone_index, person_id: person.id },
        { onConflict: 'user_id,zone_index' }
      )
  }

  const today = new Date().toISOString().slice(0, 10)
  const { data: folder } = await supabase
    .from('folders')
    .select('id')
    .eq('user_id', userId)
    .eq('date_start', today)
    .single()

  if (folder) {
    await supabase
      .from('folder_people')
      .upsert({ folder_id: folder.id, person_id: person.id }, { onConflict: 'folder_id,person_id' })
  }

  return c.json({
    person: {
      ...person,
      latest_memory: transcript.slice(0, 100),
      memories: memory ? [memory] : [],
    },
  })
})

async function extractPersonFromTranscript(
  transcript: string
): Promise<{ name: string; company?: string; topics: string[] } | null> {
  try {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      max_tokens: 128,
      messages: [
        {
          role: 'user',
          content: `Extract person info from this voice intro at a web3/tech event.
Return JSON only, no markdown: {"name":"<full name>","company":"<company or project, or null>","topics":["<2-3 topic tags>"]}
If no name found, return: {"name":null}
Transcript: "${transcript}"`,
        },
      ],
    })

    const text = completion.choices[0]?.message?.content?.trim() ?? 'null'
    const parsed = JSON.parse(text) as { name: string | null; company?: string; topics?: string[] }
    if (!parsed?.name) return null
    return { name: parsed.name, company: parsed.company ?? undefined, topics: parsed.topics ?? [] }
  } catch {
    return null
  }
}

export default voice
