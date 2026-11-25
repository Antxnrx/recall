import { createMiddleware } from 'hono/factory'
import { validateInitData, type TelegramUser } from '../lib/telegram-auth.js'

declare module 'hono' {
  interface ContextVariableMap {
    telegramUser: TelegramUser
    userId: string
  }
}

export const telegramAuth = createMiddleware(async (c, next) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  if (!botToken) {
    return c.json({ error: 'Bot not configured' }, 500)
  }

  const initData = c.req.header('x-telegram-init-data') ?? ''

  // Dev bypass: skip auth when TELEGRAM_BOT_TOKEN is placeholder and env is dev
  if (process.env.NODE_ENV === 'development' && initData === 'dev') {
    c.set('telegramUser', { id: 0, first_name: 'Dev', auth_date: Date.now() / 1000 })
    c.set('userId', 'dev-user-id')
    return next()
  }

  const user = validateInitData(initData, botToken)
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  c.set('telegramUser', user)
  return next()
})
