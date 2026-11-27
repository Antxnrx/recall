import { loadConfig } from '../src/config.js'
import { buildDeps, type Deps } from '../src/deps.js'
import { createApp } from '../src/app.js'
import { FakeCalendar, seedDemoCalendar } from '../src/providers/calendar.js'
import { FakeMailer } from '../src/providers/mail.js'
import { FakeTranscriber } from '../src/providers/stt.js'
import { RulesInterpreter } from '../src/services/interpreter.js'
import { MemoryStore } from '../src/store/memory.js'
import type { User } from '../src/store/types.js'

export const NOW = new Date('2026-11-30T10:00:00.000Z') // 14:00 in Dubai

export async function setup(opts: { now?: Date; noteSendDelayMs?: number } = {}) {
  const now = opts.now ?? NOW
  const cfg = loadConfig({ DEMO_MODE: 'true', PUBLIC_BASE_URL: 'http://recall.test', INTERNAL_SECRET: 'internal-test', LINK_SECRET: 'link-test-secret', UNDO_WINDOW_MS: '60000' })
  const store = new MemoryStore()
  const calendar = new FakeCalendar()
  seedDemoCalendar(calendar, now)
  const mailer = new FakeMailer()
  const deps: Deps = await buildDeps(cfg, { store, calendar, mailer, transcriber: new FakeTranscriber(), interpreter: new RulesInterpreter(), now: () => now, noteSendDelayMs: opts.noteSendDelayMs ?? 30 })
  const app = createApp(deps)
  return { cfg, deps, app, store, calendar, mailer, now }
}

export async function pairedUser(deps: Deps, name = 'Megh Vyas', telegramId = 1): Promise<{ user: User; token: string }> {
  const { code, deviceToken } = await deps.pairing.start()
  const { user } = await deps.pairing.claim(code, { id: telegramId, first_name: name.split(' ')[0], last_name: name.split(' ')[1] })
  const updated = await deps.store.updateUser(user.id, { tz: 'Asia/Dubai', googleEmail: 'megh@recall.demo' })
  return { user: updated, token: deviceToken }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
