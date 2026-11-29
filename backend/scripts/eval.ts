// Offline eval for the voice interpreter.
//   npm run eval                 → deterministic rules (no keys)
//   GROQ_API_KEY=… npm run eval → also the Groq interpreter (GROQ_LLM_MODEL, default openai/gpt-oss-120b)
//   ANTHROPIC_API_KEY=… npm run eval → also Claude (costs a few cents)
// Writes evals/results.json for the README.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ClaudeInterpreter, GroqInterpreter, RulesInterpreter, type Interpreter } from '../src/services/interpreter.js'
import { GroqKeys } from '../src/providers/groq.js'
import { validateCommitments } from '../src/services/notes.js'

const dir = join(import.meta.dirname, '..', 'evals')
const intents = JSON.parse(readFileSync(join(dir, 'intents.json'), 'utf8')) as { text: string; intent: string; minutes?: number; when?: string }[]
const notes = JSON.parse(readFileSync(join(dir, 'notes.json'), 'utf8')) as { text: string; attendees: string[]; person: string; commitments: [string, string][] }[]

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0

async function evaluate(name: string, it: Interpreter) {
  let intentOk = 0
  let minutesOk = 0
  let minutesTotal = 0
  const intentLatency: number[] = []
  const misses: string[] = []
  for (const c of intents) {
    const t0 = performance.now()
    const out = await it.command(c.text, { attendees: [] })
    intentLatency.push(performance.now() - t0)
    const ok = out.intent === c.intent
    if (ok) intentOk++
    else misses.push(`intent "${c.text}": got ${out.intent}, want ${c.intent}`)
    if (c.minutes !== undefined && c.intent === out.intent) {
      minutesTotal++
      if (out.minutes === c.minutes) minutesOk++
      else misses.push(`minutes "${c.text}": got ${out.minutes}, want ${c.minutes}`)
    }
  }

  let tp = 0
  let fp = 0
  let fn = 0
  let personOk = 0
  let invented = 0
  const noteLatency: number[] = []
  for (const n of notes) {
    const t0 = performance.now()
    const out = await it.note(n.text, { attendees: n.attendees })
    noteLatency.push(performance.now() - t0)
    if (out.person === n.person) personOk++
    const { kept, dropped } = validateCommitments(n.text, out.commitments)
    invented += dropped
    const matched = new Set<number>()
    for (const k of kept) {
      const i = n.commitments.findIndex(([who, key], idx) => !matched.has(idx) && who === k.who && k.what.toLowerCase().includes(key))
      if (i >= 0) {
        matched.add(i)
        tp++
      } else {
        fp++
        misses.push(`note: extra ${k.who} "${k.what}" in "${n.text.slice(0, 40)}…"`)
      }
    }
    fn += n.commitments.length - matched.size
  }
  const precision = tp + fp ? tp / (tp + fp) : 1
  const recall = tp + fn ? tp / (tp + fn) : 1
  return {
    interpreter: name,
    intentAccuracy: `${intentOk}/${intents.length}`,
    minutesAccuracy: `${minutesOk}/${minutesTotal}`,
    personAccuracy: `${personOk}/${notes.length}`,
    commitmentPrecision: Number(precision.toFixed(2)),
    commitmentRecall: Number(recall.toFixed(2)),
    unquotedCommitmentsDropped: invented,
    medianIntentMs: Math.round(median(intentLatency)),
    medianNoteMs: Math.round(median(noteLatency)),
    misses,
  }
}

const results = [await evaluate('rules (no keys)', new RulesInterpreter())]
if (process.env.GROQ_API_KEY) {
  const model = process.env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b'
  results.push(await evaluate(`groq (${model})`, new GroqInterpreter(new GroqKeys(process.env.GROQ_API_KEY.split(',')), model)))
}
if (process.env.ANTHROPIC_API_KEY) results.push(await evaluate(`claude (${process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'})`, new ClaudeInterpreter(process.env.ANTHROPIC_API_KEY, process.env.ANTHROPIC_MODEL || 'claude-opus-5-5')))

for (const r of results) {
  const { misses, ...summary } = r
  console.table(summary)
  if (misses.length) console.log(misses.map((m) => `  · ${m}`).join('\n'))
}
writeFileSync(join(dir, 'results.json'), JSON.stringify({ date: new Date().toISOString(), cases: { intents: intents.length, notes: notes.length }, results }, null, 2) + '\n')
