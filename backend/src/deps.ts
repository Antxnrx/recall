import type { Config } from './config.js'
import { FakeCalendar, GoogleCalendar, seedDemoCalendar, type CalendarProvider } from './providers/calendar.js'
import { FakeMailer, GmailMailer, type Mailer } from './providers/mail.js'
import { FakeTranscriber, GroqTranscriber, type Transcriber } from './providers/stt.js'
import { RecallBus } from './services/events.js'
import { Glass } from './services/glass.js'
import { GoogleAuth } from './services/googleAuth.js'
import { ClaudeInterpreter, GroqInterpreter, RulesInterpreter, type Interpreter } from './services/interpreter.js'
import { GroqKeys } from './providers/groq.js'
import { Ledger } from './services/ledger.js'
import { Meetings } from './services/meetings.js'
import { Notes } from './services/notes.js'
import { Pairing } from './services/pairing.js'
import { SameCards } from './services/sameCard.js'
import { Connect } from './services/connect.js'
import { FakeMessenger, type Messenger } from './services/messenger.js'
import { Nudges } from './services/nudges.js'
import type { Profiles } from './services/profiles.js'
import { Receipts } from './services/receipts.js'
import { Vault } from './services/vault.js'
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
  messenger: Messenger
  vault: Vault
  connect: Connect
  receipts: Receipts
  nudges: Nudges
  now: () => Date
}

export interface DepOverrides {
  store?: Store
  calendar?: CalendarProvider
  mailer?: Mailer
  transcriber?: Transcriber
  interpreter?: Interpreter
  messenger?: Messenger
  profiles?: Profiles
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
  // One Groq key pool for speech-to-text and the interpreter, so rotation and fall-through are shared.
  const groq = cfg.groqApiKeys.length && !cfg.demoMode ? new GroqKeys(cfg.groqApiKeys) : undefined
  const transcriber = o.transcriber ?? (groq ? new GroqTranscriber(groq, cfg.groqModel) : new FakeTranscriber())
  // Claude when ANTHROPIC_API_KEY is set, else Groq when there are Groq keys, else deterministic rules.
  const interpreter =
    o.interpreter ??
    (cfg.anthropicApiKey ? new ClaudeInterpreter(cfg.anthropicApiKey, cfg.anthropicModel) : groq ? new GroqInterpreter(groq, cfg.groqLlmModel) : new RulesInterpreter())
  const messenger = o.messenger ?? (cfg.telegram.botToken ? await grammyMessenger(cfg.telegram.botToken) : new FakeMessenger())
  const meetings = new Meetings(store, calendar, mailer, ledger, bus, { lookaheadMinutes: cfg.lookaheadMinutes, undoWindowMs: cfg.undoWindowMs, noteSendDelayMs: o.noteSendDelayMs ?? 8_000, now, messenger })
  const glass = new Glass(store, ledger, bus, now)
  const pairing = new Pairing(store, google, ledger, bus, now)

  const notes = new Notes(store, calendar, interpreter, glass, ledger, bus, now)
  const sameCards = new SameCards(store, interpreter, ledger, bus, cfg.linkSecret, cfg.publicBaseUrl, now)
  const vault = new Vault(store, ledger, now, { secret: cfg.linkSecret, baseUrl: cfg.publicBaseUrl })
  const profiles = o.profiles ?? (cfg.telegram.botToken ? await telegramProfiles(cfg.telegram.botToken) : undefined)
  const connect = new Connect(store, vault, ledger, bus, cfg.telegram.botUsername, profiles)
  const receipts = new Receipts(store, ledger, messenger, { miniAppUrl: cfg.miniAppUrl, now })
  const nudges = new Nudges(store, meetings, messenger, { miniAppUrl: cfg.miniAppUrl, demoMode: cfg.demoMode, now })
  // A note about a connected person goes out as a receipt before the lens says "saved".
  notes.afterSave.push((e) => receipts.onNoteSaved(e))
  notes.onNewPerson = async (user, person) => vault.fileToday(user, person.id)
  return { cfg, store, bus, ledger, google, calendar, mailer, transcriber, interpreter, glass, pairing, meetings, notes, sameCards, messenger, vault, connect, receipts, nudges, now }
}

async function supabaseStore(cfg: Config): Promise<Store> {
  const { SupabaseStore } = await import('./store/supabase.js')
  return new SupabaseStore(cfg.supabaseUrl!, cfg.supabaseServiceKey!)
}

async function grammyMessenger(token: string): Promise<Messenger> {
  const [{ Api }, { GrammyMessenger }] = await Promise.all([import('grammy'), import('./bot/messenger.js')])
  return new GrammyMessenger(new Api(token))
}

async function telegramProfiles(token: string): Promise<Profiles> {
  const [{ Api }, { TelegramProfiles }] = await Promise.all([import('grammy'), import('./bot/profiles.js')])
  return new TelegramProfiles(new Api(token), token)
}
