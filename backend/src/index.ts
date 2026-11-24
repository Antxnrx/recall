import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'

const app = new Hono()

app.use('*', logger())
app.use('*', cors())

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'recall-api', ts: new Date().toISOString() })
})

// Routes mounted here as milestones progress
// import people from './routes/people.js'
// import folders from './routes/folders.js'
// import voice from './routes/voice.js'
// import telegram from './routes/telegram.js'
// app.route('/api/people', people)
// app.route('/api/folders', folders)
// app.route('/api/voice', voice)
// app.route('/api/telegram', telegram)

const port = Number(process.env.PORT) || 3000
console.log(`Recall API running on http://localhost:${port}`)

serve({ fetch: app.fetch, port })
