import { randomBytes } from 'node:crypto'

export interface Config {
  port: number
  publicBaseUrl: string
  demoMode: boolean
  /** 32-byte key (hex or base64) used to encrypt Google tokens at rest. */
  tokenEncKey: Buffer
  /** Secret for signed links (OAuth state, Same Card links, status pages). */
  linkSecret: string
  /** Shared secret Anton's bot uses to call /internal/* routes. */
  internalSecret: string
  google: { clientId?: string; clientSecret?: string; redirectUri: string }
  anthropicApiKey?: string
  anthropicModel: string
  /** One or more Groq keys, used round robin (GROQ_API_KEY, comma-separated). */
  groqApiKeys: string[]
  groqModel: string
  /** Groq chat model for the interpreter when there is no Anthropic key. */
  groqLlmModel: string
  supabaseUrl?: string
  supabaseServiceKey?: string
  /** How long a confirmed write can be undone (server side). */
  undoWindowMs: number
  /** Window for "next meeting". */
  lookaheadMinutes: number
  /** Allowed CORS origins ("*" for any). */
  corsOrigins: string[]
  telegram: {
    /** Bot token from @BotFather. Without it the bot is off and messages go to an in-memory outbox. */
    botToken?: string
    botUsername: string
    /** Webhook mode when set (and PUBLIC_BASE_URL is https); long polling otherwise. */
    webhookSecret?: string
  }
  /** Where the Mini App is served (must be https for Telegram). */
  miniAppUrl: string
  /** Built Mini App files served at /app/ (telegram-app/dist). */
  miniAppDir: string
  /** Static landing page (index.html + assets) served at / and /site/. */
  siteDir: string
}

function parseKey(raw: string | undefined, name: string, demo: boolean): Buffer {
  if (!raw) {
    if (demo) return randomBytes(32)
    throw new Error(`${name} is required (32-byte hex or base64)`)
  }
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64')
  if (buf.length !== 32) throw new Error(`${name} must decode to 32 bytes`)
  return buf
}

function required(env: NodeJS.ProcessEnv, name: string, demo: boolean, fallback: () => string): string {
  const v = env[name]
  if (v) return v
  if (demo) return fallback()
  throw new Error(`${name} is required`)
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const demoMode = env.DEMO_MODE === 'true'
  const port = Number(env.PORT) || 3000
  const publicBaseUrl = (env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/+$/, '')
  return {
    port,
    publicBaseUrl,
    demoMode,
    tokenEncKey: parseKey(env.TOKEN_ENC_KEY, 'TOKEN_ENC_KEY', demoMode),
    linkSecret: required(env, 'LINK_SECRET', demoMode, () => randomBytes(32).toString('hex')),
    internalSecret: required(env, 'INTERNAL_SECRET', demoMode, () => 'demo-internal-secret'),
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: env.GOOGLE_REDIRECT_URI || `${publicBaseUrl}/oauth/google/callback`,
    },
    anthropicApiKey: env.ANTHROPIC_API_KEY,
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-opus-5-5',
    groqApiKeys: (env.GROQ_API_KEY ?? '').split(',').map((k) => k.trim()).filter(Boolean),
    groqModel: env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
    groqLlmModel: env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b',
    supabaseUrl: env.SUPABASE_URL,
    supabaseServiceKey: env.SUPABASE_SERVICE_KEY,
    undoWindowMs: Number(env.UNDO_WINDOW_MS) || 60_000,
    lookaheadMinutes: Number(env.LOOKAHEAD_MINUTES) || 60,
    corsOrigins: (env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean),
    telegram: {
      botToken: env.TELEGRAM_BOT_TOKEN || undefined,
      botUsername: (env.TELEGRAM_BOT_USERNAME || 'recallg2_bot').replace(/^@/, ''),
      webhookSecret: env.TELEGRAM_WEBHOOK_SECRET || undefined,
    },
    miniAppUrl: env.MINIAPP_URL || `${publicBaseUrl}/app/`,
    miniAppDir: env.MINIAPP_DIR || '../telegram-app/dist',
    siteDir: env.SITE_DIR || './site',
  }
}
