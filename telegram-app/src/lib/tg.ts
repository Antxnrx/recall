import WebApp from '@twa-dev/sdk'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

/** True inside Telegram (signed initData present). */
export const inTelegram = () => Boolean(window.Telegram?.WebApp?.initData)

const safe = (fn: () => void) => {
  if (!inTelegram()) return
  try {
    fn()
  } catch {
    /* older Telegram clients */
  }
}

export const haptic = {
  tap: () => safe(() => WebApp.HapticFeedback.impactOccurred('light')),
  press: () => safe(() => WebApp.HapticFeedback.impactOccurred('medium')),
  select: () => safe(() => WebApp.HapticFeedback.selectionChanged()),
  ok: () => safe(() => WebApp.HapticFeedback.notificationOccurred('success')),
  warn: () => safe(() => WebApp.HapticFeedback.notificationOccurred('warning')),
}

/** Opens t.me links inside Telegram, everything else in the browser. */
export function openLink(url: string) {
  if (inTelegram()) {
    if (url.startsWith('https://t.me/')) WebApp.openTelegramLink(url)
    else WebApp.openLink(url)
  } else window.open(url, '_blank', 'noopener')
}

/**
 * Opens Telegram's chat picker with "@bot <query>" in the input, so the bot's inline results
 * (your card, a Same Card) can be sent into any chat. Returns false outside Telegram.
 */
export function shareInline(query: string): boolean {
  const tg = window.Telegram?.WebApp as unknown as { switchInlineQuery?: (q: string, types?: string[]) => void } | undefined
  if (!inTelegram() || !tg?.switchInlineQuery) return false
  try {
    tg.switchInlineQuery(query, ['users', 'groups', 'channels'])
    return true
  } catch {
    return false
  }
}

/** Telegram's back button on sub-pages. */
export function useBack(enabled = true) {
  const navigate = useNavigate()
  useEffect(() => {
    if (!enabled || !inTelegram()) return
    const go = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))
    WebApp.BackButton.show()
    WebApp.BackButton.onClick(go)
    return () => {
      WebApp.BackButton.offClick(go)
      WebApp.BackButton.hide()
    }
  }, [enabled, navigate])
}
