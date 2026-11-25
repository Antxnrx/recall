import { Hono } from 'hono'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'

const people = new Hono()

people.use('*', telegramAuth)

people.get('/', async (c) => {
  const tgUser = c.get('telegramUser')

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { data, error } = await supabase
    .from('people')
    .select('*')
    .eq('user_id', recallUser.id)
    .order('updated_at', { ascending: false })

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

people.get('/:id', async (c) => {
  const tgUser = c.get('telegramUser')
  const { id } = c.req.param()

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { data: person, error } = await supabase
    .from('people')
    .select('*')
    .eq('id', id)
    .eq('user_id', recallUser.id)
    .single()

  if (error || !person) return c.json({ error: 'Not found' }, 404)

  const { data: memories } = await supabase
    .from('memories')
    .select('*')
    .eq('person_id', id)
    .order('captured_at', { ascending: false })

  return c.json({ ...person, memories: memories ?? [], latest_memory: memories?.[0]?.content ?? null })
})

people.post('/', async (c) => {
  const tgUser = c.get('telegramUser')
  const body = await c.req.json()

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { data, error } = await supabase
    .from('people')
    .insert({ ...body, user_id: recallUser.id })
    .select()
    .single()

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data, 201)
})

people.patch('/:id', async (c) => {
  const tgUser = c.get('telegramUser')
  const { id } = c.req.param()
  const body = await c.req.json()

  const { data: recallUser } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .single()

  if (!recallUser) return c.json({ error: 'User not found' }, 404)

  const { data, error } = await supabase
    .from('people')
    .update(body)
    .eq('id', id)
    .eq('user_id', recallUser.id)
    .select()
    .single()

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

export default people
