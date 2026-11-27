import type { Config } from './config.js'
import { FakeCalendar, GoogleCalendar, seedDemoCalendar, type CalendarProvider } from './providers/calendar.js'
import { FakeMailer, GmailMailer, type Mailer } from './providers/mail.js'
import { FakeTranscriber, GroqTranscriber, type Transcriber } from './providers/stt.js'
import { RecallBus } from './services/events.js'
import { Glass } from './services/glass.js'
import { GoogleAuth } from './services/googleAuth.js'
import { ClaudeInterpreter, RulesInterpreter, type Interpreter } from './services/interpreter.js'
import { Ledger } from './services/ledger.js'
import { Meetings } from './services/meetings.js'
import { Notes } from './services/notes.js'
import { Pairing } from './services/pairing.js'
import { SameCards } from './services/sameCard.js'
import { MemoryStore } from './store/memory.js'
import type { Store } from './store/types.js'

export interface Deps {
  cfg: Config
  store: Store
  bus: RecallBus
  ledger: Ledger
  google: GoogleAuth
  calendar: CalendarProvider
  mailer: Mailer
  transcriber: Transcriber
  interpreter: Interpreter
  glass: Glass
  pairing: Pairing
  meetings: Meetings
  notes: Notes
  sameCards: SameCards
  now: () => Date
}

export interface DepOverrides {
  store?: Store
  calendar?: CalendarProvider
  mailer?: Mailer
  transcriber?: Transcriber
  interpreter?: Interpreter
  now?: () => Date
  noteSendDelayMs?: number
}

export async function buildDeps(cfg: Config, o: DepOverrides = {}): Promise<Deps> {
  const now = o.now ?? (() => new Date())
  const store = o.store ?? (cfg.supabaseUrl && cfg.supabaseServiceKey && !cfg.demoMode ? await supabaseStore(cfg) : new MemoryStore())
  const bus = new RecallBus()
  const ledger = new Ledger(store)
  const google = new GoogleAuth(cfg, store)

  let calendar = o.calendar
  let mailer = o.mailer
  if (!calendar || !mailer) {
    if (cfg.demoMode) {
      const fake = new FakeCalendar()
      seedDemoCalendar(fake, now())
      calendar ??= fake
      mailer ??= new FakeMailer()
    } else {
      calendar ??= new GoogleCalendar(google.accessToken)
      mailer ??= new GmailMailer(google.accessToken)
    }
  }
  const transcriber = o.transcriber ?? (cfg.groqApiKey && !cfg.demoMode ? new GroqTranscriber(cfg.groqApiKey, cfg.groqModel) : new FakeTranscriber())
  const interpreter = o.interpreter ?? (cfg.anthropicApiKey ? new ClaudeInterpreter(cfg.anthropicApiKey, cfg.anthropicModel) : new RulesInterpreter())
  const glass = new Glass(store, ledger, bus, now)
  const pairing = new Pairing(store, google, ledger, bus, now)
  const meetings = new Meetings(store, calendar, mailer, ledger, bus, { lookaheadMinutes: cfg.lookaheadMinutes, undoWindowMs: cfg.undoWindowMs, noteSendDelayMs: o.noteSendDelayMs ?? 8_000, now })
  const notes = new Notes(store, calendar, interpreter, glass, ledger, bus, now)
  const sameCards = new SameCards(store, interpreter, ledger, bus, cfg.linkSecret, cfg.publicBaseUrl, now)
  return { cfg, store, bus, ledger, google, calendar, mailer, transcriber, interpreter, glass, pairing, meetings, notes, sameCards, now }
}

async function supabaseStore(cfg: Config): Promise<Store> {
  const { SupabaseStore } = await import('./store/supabase.js')
  return new SupabaseStore(cfg.supabaseUrl!, cfg.supabaseServiceKey!)
}
