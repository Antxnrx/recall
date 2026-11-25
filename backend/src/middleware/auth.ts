import { createMiddleware } from 'hono/factory'
import { validateInitData, type TelegramUser } from '../lib/telegram-auth.js'
import { supabase } from '../lib/supabase.js'

declare module 'hono' {
  interface ContextVariableMap {
    telegramUser: TelegramUser
    userId: string
  }
}

export const telegramAuth = createMiddleware(async (c, next) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  if (!botToken) return c.json({ error: 'Bot not configured' }, 500)

  const initData = c.req.header('x-telegram-init-data') ?? ''

  let tgUser: TelegramUser

  if (process.env.NODE_ENV === 'development' && initData === 'dev') {
    tgUser = { id: 0, first_name: 'Dev', auth_date: Math.floor(Date.now() / 1000) }
  } else {
    const user = validateInitData(initData, botToken)
    if (!user) return c.json({ error: 'Unauthorized' }, 401)
    tgUser = user
  }

  const { data, error } = await supabase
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

  if (error || !data) return c.json({ error: 'Failed to resolve user' }, 500)

  c.set('telegramUser', tgUser)
  c.set('userId', data.id)
  return next()
})
