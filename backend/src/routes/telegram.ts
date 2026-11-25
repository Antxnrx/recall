import { Hono } from 'hono'
import { Bot } from 'grammy'
import { telegramAuth } from '../middleware/auth.js'
import { supabase } from '../lib/supabase.js'
import { classifyPerson } from '../lib/claude.js'

const telegram = new Hono()

// ── Bot ──────────────────────────────────────────────────────────────────────

let bot: Bot | null = null

export function initBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return

  bot = new Bot(token)

  bot.command('start', async (ctx) => {
    const appUrl = process.env.MINI_APP_URL ?? 'https://t.me'
    await ctx.reply('Welcome to Recall! Tap below to open your memory vault.', {
      reply_markup: {
        inline_keyboard: [[{ text: '🧠 Open Recall', web_app: { url: appUrl } }]],
      },
    })
  })

  bot.start().catch(console.error)
  console.log('Telegram bot started')
}

// ── Webhook (for production) ─────────────────────────────────────────────────

telegram.post('/webhook', async (c) => {
  if (!bot) return c.json({ ok: false }, 503)
  const update = await c.req.json()
  await bot.handleUpdate(update)
  return c.json({ ok: true })
})

// ── Contact sync ─────────────────────────────────────────────────────────────

telegram.post('/sync', telegramAuth, async (c) => {
  const tgUser = c.get('telegramUser')

  // Upsert the caller as a recall_user
  const { data: recallUser, error: upsertErr } = await supabase
    .from('recall_users')
    .upsert(
      {
        telegram_id: tgUser.id,
        username: tgUser.username ?? null,
        first_name: tgUser.first_name,
        last_name: tgUser.last_name ?? null,
      },
      { onConflict: 'telegram_id' }
    )
    .select('id')
    .single()

  if (upsertErr || !recallUser) return c.json({ error: 'Failed to create user' }, 500)

  const userId = recallUser.id

  // Ensure today's folder exists
  const today = new Date().toISOString().slice(0, 10)
  const folderName = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })

  const { data: existingFolder } = await supabase
    .from('folders')
    .select('id')
    .eq('user_id', userId)
    .eq('date_start', today)
    .single()

  let folderId: string

  if (existingFolder) {
    folderId = existingFolder.id
  } else {
    const { data: newFolder, error: folderErr } = await supabase
      .from('folders')
      .insert({ user_id: userId, name: folderName, date_start: today, date_end: today })
      .select('id')
      .single()

    if (folderErr || !newFolder) return c.json({ error: 'Failed to create folder' }, 500)
    folderId = newFolder.id
  }

  // The Telegram Bot API does not expose a contacts list directly —
  // we seed from any contacts passed by the client (name + username pairs),
  // or from the Telegram group member list if available.
  const { contacts } = await c.req.json<{
    contacts?: Array<{ name: string; username?: string; telegram_id?: number }>
  }>()

  if (!contacts?.length) {
    return c.json({ synced: 0, folder_id: folderId })
  }

  let synced = 0

  for (const contact of contacts) {
    // Skip duplicates already in DB for this user
    const { data: existing } = await supabase
      .from('people')
      .select('id')
      .eq('user_id', userId)
      .eq('name', contact.name)
      .maybeSingle()

    if (existing) {
      // Add to today's folder if not already there
      await supabase
        .from('folder_people')
        .upsert({ folder_id: folderId, person_id: existing.id }, { onConflict: 'folder_id,person_id' })
      synced++
      continue
    }

    // Classify with Claude
    const { role, topics } = await classifyPerson({
      name: contact.name,
      username: contact.username,
    })

    const { data: person, error: personErr } = await supabase
      .from('people')
      .insert({
        user_id: userId,
        name: contact.name,
        telegram_username: contact.username ?? null,
        telegram_id: contact.telegram_id ?? null,
        role_badge: role,
        topics,
        level: 1,
        message_count: 0,
        mutual_groups: 0,
      })
      .select('id')
      .single()

    if (personErr || !person) continue

    await supabase
      .from('folder_people')
      .insert({ folder_id: folderId, person_id: person.id })

    synced++
  }

  return c.json({ synced, folder_id: folderId })
})

export default telegram
