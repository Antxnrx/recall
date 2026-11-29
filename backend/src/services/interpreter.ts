import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { GroqKeys } from '../providers/groq.js'
import { parseMinutes } from './timeparse.js'

export const ROLE_BADGES = ['Builder', 'Trader', 'Creator', 'Investor', 'Protocol', 'Other'] as const

export const CommandIntentSchema = z.object({
  intent: z.enum(['push', 'late_note', 'move_to', 'unknown']),
  minutes: z.number().int().nullable(),
  target_time_text: z.string().nullable(),
  confidence: z.number(),
})
export type CommandIntent = z.infer<typeof CommandIntentSchema>

export const NoteExtractionSchema = z.object({
  person: z.string().nullable(),
  company: z.string().nullable(),
  role_badge: z.enum(ROLE_BADGES).nullable(),
  topics: z.array(z.string()),
  commitments: z.array(
    z.object({
      who: z.enum(['me', 'them']),
      what: z.string(),
      due_text: z.string().nullable(),
      quote: z.string(),
    }),
  ),
})
export type NoteExtraction = z.infer<typeof NoteExtractionSchema>

export interface InterpretContext {
  /** Names of the people in the current meeting, to resolve "she", first names, etc. */
  attendees: string[]
  meetingTitle?: string
}

export interface Interpreter {
  command(transcript: string, ctx: InterpretContext): Promise<CommandIntent>
  note(transcript: string, ctx: InterpretContext): Promise<NoteExtraction>
  followUp(input: { fromName: string; toName: string; mine: string[]; theirs: string[] }): Promise<string>
}

// ---------------------------------------------------------------------------
// Deterministic rules: no keys needed (DEMO_MODE, tests, and the fallback when
// the model is unavailable or declines).
// ---------------------------------------------------------------------------

const COMMIT_VERBS = 'send|share|intro(?:duce)?|follow up|email|call|book|review|draft|prepare|ship|sign|forward|connect|check|get back'
const DUE_RE = /\b(?:by|on|before|next)\s+((?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|end of (?:day|week)|eod|eow|\d{1,2}(?:st|nd|rd|th)?(?:\s+\w+)?)\b/i

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\s*;\s*|\s+and then\s+/i).map((s) => s.trim()).filter(Boolean)
}

export class RulesInterpreter implements Interpreter {
  async command(transcript: string): Promise<CommandIntent> {
    const t = transcript.toLowerCase()
    const minutes = parseMinutes(t) ?? null
    if (/\b(late|running behind|be there in)\b/.test(t) && !/\b(push|move|delay|shift|reschedule)\b/.test(t)) {
      return { intent: 'late_note', minutes: minutes ?? 10, target_time_text: null, confidence: 0.8 }
    }
    const moveTo = t.match(/\b(?:move|reschedule|shift)\b.*?\b(?:to|for|until)\s+(.+)$/)
    if (moveTo && !/\b(?:by|later)\b/.test(moveTo[1]) && !/^\d{1,3}\s*(?:min|minutes)/.test(moveTo[1])) {
      return { intent: 'move_to', minutes: null, target_time_text: moveTo[1].replace(/[.?!]+$/, ''), confidence: 0.7 }
    }
    if (/\b(push|delay|move|shift)\b/.test(t) && minutes) {
      return { intent: 'push', minutes, target_time_text: null, confidence: 0.8 }
    }
    return { intent: 'unknown', minutes: null, target_time_text: null, confidence: 0 }
  }

  async note(transcript: string, ctx: InterpretContext): Promise<NoteExtraction> {
    const text = transcript.trim()
    const lower = text.toLowerCase()
    const person = ctx.attendees.find((n) => lower.includes(n.toLowerCase().split(/\s+/)[0])) ?? null
    const company = text.match(/\b(?:from|at|works at|with)\s+([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*)?)/)?.[1] ?? null
    const commitments: NoteExtraction['commitments'] = []
    for (const s of sentences(text)) {
      const mine = s.match(new RegExp(`\\b(?:i'll|i will|i'm going to|i am going to|i can|i promised to|i owe (?:her|him|them))\\s+((?:${COMMIT_VERBS})\\b[^.?!]*)`, 'i'))
      const theirs = s.match(new RegExp(`\\b(?:she|he|they|${ctx.attendees.map((n) => n.split(/\s+/)[0]).join('|') || 'xx'})(?:'ll| will| is going to| promised to)\\s+((?:${COMMIT_VERBS})\\b[^.?!]*)`, 'i'))
      const m = mine ?? theirs
      if (!m) continue
      const due = s.match(DUE_RE)?.[1] ?? null
      const what = m[1].replace(DUE_RE, '').replace(/\s+/g, ' ').trim().replace(/[,.]$/, '')
      commitments.push({ who: mine ? 'me' : 'them', what, due_text: due, quote: s.replace(/[.?!]+$/, '') })
    }
    const topics = sentences(text)
      .filter((s) => !commitments.some((c) => c.quote === s.replace(/[.?!]+$/, '')))
      .filter((s) => !(company && s.includes(company))) // "Sarah from LayerZero" is already the company field
      .map((s) => s.replace(/^(?:met|she's|he's|they're|she is|he is)\s+/i, '').replace(/[.?!]+$/, ''))
      .filter((s) => s.length > 3 && s.length < 60)
      .slice(0, 3)
    return { person, company, role_badge: null, topics, commitments }
  }

  async followUp(input: { fromName: string; toName: string; mine: string[]; theirs: string[] }) {
    const first = input.toName.split(/\s+/)[0]
    const lines = [`Hi ${first}, great meeting today.`]
    if (input.mine.length) lines.push(`On my side: ${input.mine.join('; ')}.`)
    if (input.theirs.length) lines.push(`On yours: ${input.theirs.join('; ')}.`)
    lines.push(`Talk soon — ${input.fromName.split(/\s+/)[0]}`)
    return lines.join('\n')
  }
}

// ---------------------------------------------------------------------------
// Claude: structured outputs, low effort for latency, server-side refusal
// fallback. Any failure (network, refusal, schema) falls back to the rules.
// ---------------------------------------------------------------------------

const COMMAND_SYSTEM = `You turn one short spoken request from someone wearing smart glasses into an action on their NEXT calendar meeting.
- "push": delay the meeting by N minutes ("push it fifteen", "give me ten more minutes").
- "late_note": tell the other people they are running N minutes late, without moving the meeting.
- "move_to": move the meeting to a specific new time; copy the time words exactly into target_time_text ("tomorrow at ten").
- "unknown": anything else.
Never invent minutes that were not said. Default minutes for "late" without a number is 10.`

const NOTE_SYSTEM = `You file a private note the wearer of smart glasses dictated right after a meeting. Only the wearer's own words are in the transcript.
Extract: the person the note is about, their company, a role badge, up to 3 topics, and commitments.
Person: when the note is about someone on the attendee list, return their name exactly as written in the list ("Sarah K", not "Sarah").
Topics are the specific facts worth remembering, 2-6 words each, in the speaker's terms ("prefers tea over coffee", "ships v2 in March", "building the Recall Mini App"). Never a generic category such as "preferences", "work" or "background". Do not repeat the company or a commitment as a topic.
Commitments: "me" = the wearer promised it, "them" = the other person promised it. "what" is a short imperative phrase ("send the audit report").
"quote" MUST be copied verbatim from the transcript — the exact words that state the commitment. If you cannot quote it exactly, leave the commitment out.
due_text: the deadline words exactly as said ("Friday", "end of week"), or null.`

export class ClaudeInterpreter implements Interpreter {
  private client: Anthropic
  constructor(apiKey: string, private model: string, private fallback: Interpreter = new RulesInterpreter()) {
    this.client = new Anthropic({ apiKey, timeout: 15_000, maxRetries: 1 })
  }

  private async parse<T>(system: string, user: string, format: ReturnType<typeof betaZodOutputFormat>): Promise<T | null> {
    try {
      const msg = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 4096,
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { effort: 'low', format },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      })
      if (msg.stop_reason === 'refusal' || msg.stop_reason === 'max_tokens') return null
      return (msg.parsed_output as T | null) ?? null
    } catch (err) {
      if (err instanceof Anthropic.APIError) {
        console.warn(`[interpreter] Claude API ${err.status ?? ''}: falling back to rules`)
        return null
      }
      throw err
    }
  }

  async command(transcript: string, ctx: InterpretContext) {
    const out = await this.parse<CommandIntent>(COMMAND_SYSTEM, `Meeting: ${ctx.meetingTitle ?? 'unknown'}\nRequest: ${transcript}`, betaZodOutputFormat(CommandIntentSchema))
    return out ?? this.fallback.command(transcript, ctx)
  }

  async note(transcript: string, ctx: InterpretContext) {
    const out = await this.parse<NoteExtraction>(
      NOTE_SYSTEM,
      `Attendees: ${ctx.attendees.join(', ') || 'unknown'}\nMeeting: ${ctx.meetingTitle ?? 'unknown'}\nTranscript: ${transcript}`,
      betaZodOutputFormat(NoteExtractionSchema),
    )
    return out ?? this.fallback.note(transcript, ctx)
  }

  async followUp(input: { fromName: string; toName: string; mine: string[]; theirs: string[] }) {
    const Schema = z.object({ message: z.string() })
    const out = await this.parse<{ message: string }>(
      'Write a short, warm follow-up message (3-5 lines, plain text, no subject line) from the sender to the recipient after an in-person meeting. Mention every commitment exactly once. Do not invent anything not listed.',
      JSON.stringify(input),
      betaZodOutputFormat(Schema),
    )
    return out?.message ?? this.fallback.followUp(input)
  }
}

// ---------------------------------------------------------------------------
// Groq (OpenAI-compatible chat completions with strict JSON schema output), over the
// same key pool as speech-to-text. Any error, refusal or schema mismatch falls back to rules.
// ---------------------------------------------------------------------------

export class GroqInterpreter implements Interpreter {
  constructor(private groq: GroqKeys, private model: string, private fallback: Interpreter = new RulesInterpreter()) {}

  private async parse<T>(system: string, user: string, schema: z.ZodType<T>, name: string): Promise<T | null> {
    try {
      const res = await this.groq.post('/chat/completions', () => ({
        contentType: 'application/json',
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          reasoning_effort: 'low',
          max_completion_tokens: 2048,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          response_format: { type: 'json_schema', json_schema: { name, strict: true, schema: z.toJSONSchema(schema) } },
        }),
      }), 'Groq LLM')
      if (!res.ok) {
        console.warn(`[interpreter] Groq ${res.status}: falling back to rules`)
        return null
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] }
      const content = data.choices?.[0]?.message?.content
      if (!content) return null
      const parsed = schema.safeParse(JSON.parse(content))
      if (!parsed.success) {
        console.warn('[interpreter] Groq output did not match the schema: falling back to rules')
        return null
      }
      return parsed.data
    } catch (err) {
      console.warn(`[interpreter] Groq call failed (${(err as Error).message}): falling back to rules`)
      return null
    }
  }

  async command(transcript: string, ctx: InterpretContext) {
    const out = await this.parse(COMMAND_SYSTEM, `Meeting: ${ctx.meetingTitle ?? 'unknown'}\nRequest: ${transcript}`, CommandIntentSchema, 'command_intent')
    return out ?? this.fallback.command(transcript, ctx)
  }

  async note(transcript: string, ctx: InterpretContext) {
    const out = await this.parse(
      NOTE_SYSTEM,
      `Attendees: ${ctx.attendees.join(', ') || 'unknown'}\nMeeting: ${ctx.meetingTitle ?? 'unknown'}\nTranscript: ${transcript}`,
      NoteExtractionSchema,
      'note_extraction',
    )
    return out ?? this.fallback.note(transcript, ctx)
  }

  async followUp(input: { fromName: string; toName: string; mine: string[]; theirs: string[] }) {
    const out = await this.parse(
      'Write a short, warm follow-up message (3-5 lines, plain text, no subject line) from the sender to the recipient after an in-person meeting. Mention every commitment exactly once. Do not invent anything not listed.',
      JSON.stringify(input),
      z.object({ message: z.string() }),
      'follow_up',
    )
    return out?.message ?? this.fallback.followUp(input)
  }
}
