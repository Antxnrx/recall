import { Hono } from 'hono'
import { validateInitData } from '../lib/telegram-auth.js'
import { supabase } from '../lib/supabase.js'

const auth = new Hono()

auth.post('/telegram', async (c) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  if (!botToken) return c.json({ error: 'Bot not configured' }, 500)

  const { init_data } = await c.req.json<{ init_data: string }>()
  const user = validateInitData(init_data, botToken)
  if (!user) return c.json({ error: 'Invalid initData' }, 401)

  const { data, error } = await supabase
    .from('recall_users')
    .upsert(
      {
        telegram_id: user.id,
        username: user.username ?? null,
        first_name: user.first_name,
        last_name: user.last_name ?? null,
      },
      { onConflict: 'telegram_id' }
    )
    .select('id')
    .single()

  if (error) return c.json({ error: error.message }, 500)

  return c.json({ user_id: data.id, telegram_user: user })
})

export default auth
