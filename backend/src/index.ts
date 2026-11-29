import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { BOT_COMMANDS, createBot } from './bot/bot.js'
import { wireNotifications } from './bot/notify.js'
import { loadConfig } from './config.js'
import { buildDeps } from './deps.js'
import { GroqInterpreter } from './services/interpreter.js'

const cfg = loadConfig()
const deps = await buildDeps(cfg)

// Telegram bot: webhook when the server is public over https (production), long polling otherwise (local).
const token = cfg.telegram.botToken
const bot = token ? createBot(deps, token) : undefined
const useWebhook = Boolean(bot && cfg.telegram.webhookSecret && cfg.publicBaseUrl.startsWith('https://'))
const app = createApp(deps, { bot: useWebhook ? bot : undefined })
wireNotifications(deps)

const server = serve({ fetch: app.fetch, port: cfg.port }, () => {
  console.log(`Recall API on ${cfg.publicBaseUrl} (port ${cfg.port})${cfg.demoMode ? ' · DEMO MODE (fake calendar, no keys)' : ''}`)
  if (!cfg.demoMode && !deps.google.configured) console.warn('Google OAuth is not configured: set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET')
  console.log(`Interpreter: ${deps.interpreter.constructor.name.replace('Interpreter', '') || 'Rules'}${deps.interpreter instanceof GroqInterpreter ? ` (${cfg.groqLlmModel})` : ''}`)
  if (!token) console.warn('TELEGRAM_BOT_TOKEN not set: bot is off, messages go to /demo/outbox (demo mode)')
})

if (bot) {
  await bot.init()
  if (bot.botInfo.username !== cfg.telegram.botUsername) console.warn(`TELEGRAM_BOT_USERNAME is "${cfg.telegram.botUsername}" but the token belongs to @${bot.botInfo.username}`)
  await bot.api.setMyCommands(BOT_COMMANDS).catch((e) => console.warn('[bot] setMyCommands', e.message))
  if (cfg.miniAppUrl.startsWith('https://')) {
    await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Recall', web_app: { url: cfg.miniAppUrl } } }).catch((e) => console.warn('[bot] menu button', e.message))
  }
  if (useWebhook) {
    // Telegram refuses the webhook until it can resolve and reach the host (new DNS records, cached NXDOMAIN).
    // Keep serving the API and Mini App, and retry every minute instead of exiting.
    const url = `${cfg.publicBaseUrl}/api/telegram/webhook`
    const registerWebhook = async (attempt: number): Promise<void> => {
      try {
        await bot.api.setWebhook(url, { secret_token: cfg.telegram.webhookSecret, allowed_updates: ['message', 'callback_query', 'inline_query'], drop_pending_updates: false })
        console.log(`Telegram @${bot.botInfo.username}: webhook ${url}`)
      } catch (e) {
        console.warn(`[bot] setWebhook failed (attempt ${attempt}), retrying in 60 s: ${(e as Error).message}`)
        setTimeout(() => void registerWebhook(attempt + 1), 60_000).unref()
      }
    }
    await registerWebhook(1)
  } else {
    await bot.api.deleteWebhook()
    void bot.start({ allowed_updates: ['message', 'callback_query', 'inline_query'], onStart: (i) => console.log(`Telegram @${i.username}: long polling`) })
  }
}

// Nudges: T-10 meeting reminders and promises falling due.
const nudgeTimer = setInterval(() => void deps.nudges.tick().catch((e) => console.warn('[nudges]', e.message)), 60_000)
setTimeout(() => void deps.nudges.tick().catch(() => undefined), 5_000)

async function shutdown() {
  clearInterval(nudgeTimer)
  if (bot && !useWebhook) await bot.stop().catch(() => undefined)
  await deps.meetings.flushQueuedNotes()
  server.close()
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
