import { Hono } from 'hono'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'

const folders = new Hono()

folders.use('*', telegramAuth)

async function getUserId(telegramId: number): Promise<string | null> {
  const { data } = await supabase
    .from('recall_users')
    .select('id')
    .eq('telegram_id', telegramId)
    .single()
  return data?.id ?? null
}

folders.get('/', async (c) => {
  const userId = await getUserId(c.get('telegramUser').id)
  if (!userId) return c.json({ error: 'User not found' }, 404)

  const { data: folderRows, error } = await supabase
    .from('folders')
    .select('*')
    .eq('user_id', userId)
    .order('date_start', { ascending: false })

  if (error) return c.json({ error: error.message }, 500)

  // attach people to each folder
  const enriched = await Promise.all(
    (folderRows ?? []).map(async (folder) => {
      const { data: fp } = await supabase
        .from('folder_people')
        .select('people(*)')
        .eq('folder_id', folder.id)
      const people = fp?.map((r: any) => r.people).filter(Boolean) ?? []
      return { ...folder, people }
    })
  )

  return c.json(enriched)
})

folders.post('/', async (c) => {
  const userId = await getUserId(c.get('telegramUser').id)
  if (!userId) return c.json({ error: 'User not found' }, 404)

  const body = await c.req.json()
  const { data, error } = await supabase
    .from('folders')
    .insert({ ...body, user_id: userId })
    .select()
    .single()

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data, 201)
})

folders.patch('/:id', async (c) => {
  const userId = await getUserId(c.get('telegramUser').id)
  if (!userId) return c.json({ error: 'User not found' }, 404)

  const { id } = c.req.param()
  const { name } = await c.req.json<{ name: string }>()

  const { data, error } = await supabase
    .from('folders')
    .update({ name })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()

  if (error) return c.json({ error: error.message }, 500)
  return c.json(data)
})

folders.post('/merge', async (c) => {
  const userId = await getUserId(c.get('telegramUser').id)
  if (!userId) return c.json({ error: 'User not found' }, 404)

  const { folder_ids, name } = await c.req.json<{ folder_ids: string[]; name: string }>()

  if (!folder_ids || folder_ids.length < 2) {
    return c.json({ error: 'Need at least 2 folders to merge' }, 400)
  }

  // Collect date range from source folders
  const { data: sourceFolders, error: fetchErr } = await supabase
    .from('folders')
    .select('*')
    .in('id', folder_ids)
    .eq('user_id', userId)

  if (fetchErr || !sourceFolders?.length) return c.json({ error: 'Folders not found' }, 404)

  const dates = sourceFolders.flatMap((f) => [f.date_start, f.date_end].filter(Boolean))
  const date_start = dates.sort()[0]
  const date_end = dates.sort().at(-1)

  // Create merged folder
  const { data: merged, error: createErr } = await supabase
    .from('folders')
    .insert({ user_id: userId, name, date_start, date_end })
    .select()
    .single()

  if (createErr) return c.json({ error: createErr.message }, 500)

  // Collect all unique person IDs across source folders
  const { data: sourceLinks } = await supabase
    .from('folder_people')
    .select('person_id')
    .in('folder_id', folder_ids)

  const personIds = [...new Set((sourceLinks ?? []).map((r: any) => r.person_id))]

  if (personIds.length) {
    await supabase.from('folder_people').insert(
      personIds.map((person_id) => ({ folder_id: merged.id, person_id }))
    )

    // Re-assign memories from source folders to merged folder
    await supabase
      .from('memories')
      .update({ folder_id: merged.id })
      .in('folder_id', folder_ids)
  }

  // Delete source folders
  await supabase.from('folders').delete().in('id', folder_ids).eq('user_id', userId)

  // Return merged folder with people attached
  const { data: fp } = await supabase
    .from('folder_people')
    .select('people(*)')
    .eq('folder_id', merged.id)

  const people = fp?.map((r: any) => r.people).filter(Boolean) ?? []
  return c.json({ ...merged, people })
})

export default folders
