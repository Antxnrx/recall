import { Hono } from 'hono'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'

const zones = new Hono()

zones.use('*', telegramAuth)

zones.get('/', async (c) => {
  const userId = c.get('userId')
  const { data, error } = await supabase
    .from('zone_assignments')
    .select('zone_index, people(*)')
    .eq('user_id', userId)
    .order('zone_index')
  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

zones.post('/', async (c) => {
  const userId = c.get('userId')
  const { zone_index, person_id } = await c.req.json<{ zone_index: number; person_id: string }>()
  const { error } = await supabase
    .from('zone_assignments')
    .upsert(
      { user_id: userId, zone_index, person_id },
      { onConflict: 'user_id,zone_index' }
    )
  if (error) return c.json({ error: error.message }, 500)
  return c.json({ ok: true })
})

export default zones
