import { Hono } from 'hono'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'

const zones = new Hono()

zones.use('*', telegramAuth)

zones.get('/', async (c) => {
  const tgUser = c.get('telegramUser')

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { data, error } = await supabase
    .from('zone_assignments')
    .select('zone_index, people(*)')
    .eq('user_id', recallUser.id)
    .order('zone_index')

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

zones.post('/', async (c) => {
  const tgUser = c.get('telegramUser')
  const { zone_index, person_id } = await c.req.json<{ zone_index: number; person_id: string }>()

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { error } = await supabase
    .from('zone_assignments')
    .upsert(
      { user_id: recallUser.id, zone_index, person_id },
      { onConflict: 'user_id,zone_index' }
    )

  if (error) return c.json({ error: error.message }, 500)
  return c.json({ ok: true })
})

export default zones
