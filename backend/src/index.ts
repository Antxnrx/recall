import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import auth from './routes/auth.js'
import people from './routes/people.js'
import folders from './routes/folders.js'
import telegram from './routes/telegram.js'
import zones from './routes/zones.js'
import voice from './routes/voice.js'
import { initBot } from './routes/telegram.js'

const app = new Hono()

app.use('*', logger())
app.use('*', cors())

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'recall-api', ts: new Date().toISOString() })
})

app.route('/api/auth', auth)
app.route('/api/people', people)
app.route('/api/folders', folders)
app.route('/api/telegram', telegram)
app.route('/api/zones', zones)
app.route('/api/voice', voice)

// Serve built Mini App static files (produced by `cd telegram-app && npm run build`)
app.use('/*', serveStatic({ root: './public' }))
// SPA fallback — all unmatched routes return index.html
app.get('/*', serveStatic({ path: './public/index.html' }))

const port = Number(process.env.PORT) || 3001
console.log(`Recall API running on http://localhost:${port}`)

initBot()

serve({ fetch: app.fetch, port })
