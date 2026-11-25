import { Hono } from 'hono'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'

const people = new Hono()

people.use('*', telegramAuth)

people.get('/', async (c) => {
  const userId = c.get('userId')
  const { data, error } = await supabase
    .from('people')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) return c.json({ error: error.message }, 500)

  const enriched = await Promise.all(
    (data ?? []).map(async (person) => {
      const { data: mem } = await supabase
        .from('memories')
        .select('content')
        .eq('person_id', person.id)
        .order('captured_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return { ...person, latest_memory: mem?.content ?? null }
    })
  )
  return c.json(enriched)
})

people.get('/:id', async (c) => {
  const userId = c.get('userId')
  const { id } = c.req.param()

  const { data: person, error } = await supabase
    .from('people')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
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
  const userId = c.get('userId')
  const body = await c.req.json()
  const { data, error } = await supabase
    .from('people')
    .insert({ ...body, user_id: userId })
    .select()
    .single()
  if (error) return c.json({ error: error.message }, 500)
  return c.json(data, 201)
})

people.patch('/:id', async (c) => {
  const userId = c.get('userId')
  const { id } = c.req.param()
  const body = await c.req.json()
  const { data, error } = await supabase
    .from('people')
    .update(body)
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

export default people
