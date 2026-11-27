import { beforeEach, describe, expect, it } from 'vitest'
import { authHeader } from '../src/lib/api'
import { dateRange, itemText, shareUrl, STATUS, timeAgo } from '../src/lib/format'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  ;(globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) }
})

describe('auth header', () => {
  it('sends Telegram initData when present', () => {
    expect(authHeader('query_id=x&hash=abc', '')).toBe('query_id=x&hash=abc')
  })
  it('falls back to a demo user outside Telegram, remembered for the session', () => {
    expect(authHeader('', '')).toBe('demo:1')
    expect(authHeader('', '?demo=2')).toBe('demo:2')
    expect(authHeader('', '')).toBe('demo:2')
    expect(authHeader('', '?demo=../../x')).toBe('demo:1')
  })
})

describe('format', () => {
  it('consent status labels cover every state', () => {
    expect(Object.keys(STATUS).sort()).toEqual(['approved', 'edited', 'pending', 'private'])
  })
  it('times, dates and items', () => {
    const now = Date.parse('2026-11-30T10:00:00Z')
    expect(timeAgo('2026-11-30T09:59:40Z', now)).toBe('just now')
    expect(timeAgo('2026-11-30T09:15:00Z', now)).toBe('45m ago')
    expect(timeAgo('2026-11-28T10:00:00Z', now)).toBe('2d ago')
    expect(dateRange('2026-11-30', '2026-11-30')).toBe('30 Nov 2026')
    expect(dateRange('2026-11-20', '2026-11-30')).toBe('20 Nov 2026 – 30 Nov 2026')
    expect(itemText({ what: 'send deck' })).toBe('send deck')
    expect(itemText({ what: 'send deck', due_at: '2026-12-04T12:00:00Z' })).toMatch(/^send deck · Fri 4 Dec$/)
    expect(shareUrl('Hi & bye', 'https://x.test')).toBe('https://t.me/share/url?url=https%3A%2F%2Fx.test&text=Hi%20%26%20bye')
  })
})
