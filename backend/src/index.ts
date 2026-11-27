import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { buildDeps } from './deps.js'

const cfg = loadConfig()
const deps = await buildDeps(cfg)
const app = createApp(deps)

// Telegram workstream: mount bot/Mini App routes on `app` and subscribe to
// `deps.bus` events ('pairing.claimed', 'note.saved', 'samecard.locked', …).

const server = serve({ fetch: app.fetch, port: cfg.port }, () => {
  console.log(`Recall API on ${cfg.publicBaseUrl} (port ${cfg.port})${cfg.demoMode ? ' · DEMO MODE (fake calendar, no keys)' : ''}`)
  if (!cfg.demoMode && !deps.google.configured) console.warn('Google OAuth is not configured: set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET')
  if (!cfg.anthropicApiKey) console.warn('ANTHROPIC_API_KEY not set: using the deterministic interpreter')
})

async function shutdown() {
  await deps.meetings.flushQueuedNotes()
  server.close()
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
