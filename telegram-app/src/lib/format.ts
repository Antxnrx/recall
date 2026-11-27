import type { ConsentStatus, Item } from '../types'

export const STATUS: Record<ConsentStatus, { icon: string; label: string; color: string }> = {
  approved: { icon: '✓', label: 'Approved by them', color: '#30d158' },
  edited: { icon: '✎', label: 'Corrected by them', color: '#ffd60a' },
  pending: { icon: '○', label: 'Waiting for their OK', color: '#8e8e93' },
  private: { icon: '🔒', label: 'Private to you', color: '#636366' },
}

export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function itemText(i: Item): string {
  return i.due_at ? `${i.what} · ${day(i.due_at)}` : i.what
}

export function dateRange(start: string, end: string): string {
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`
}

export function shareUrl(text: string, url: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
}
