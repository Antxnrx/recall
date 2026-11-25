import type { RoleBadge } from '../types'

export const BADGE_CONFIG: Record<RoleBadge, { color: string; bg: string; icon: string }> = {
  Builder:  { color: '#3B82F6', bg: 'rgba(59,130,246,0.15)',  icon: '⬡' },
  Trader:   { color: '#10B981', bg: 'rgba(16,185,129,0.15)',  icon: '◈' },
  Creator:  { color: '#F59E0B', bg: 'rgba(245,158,11,0.15)',  icon: '◇' },
  Investor: { color: '#8B5CF6', bg: 'rgba(139,92,246,0.15)',  icon: '◆' },
  Protocol: { color: '#EC4899', bg: 'rgba(236,72,153,0.15)',  icon: '⬢' },
  Other:    { color: '#6B7280', bg: 'rgba(107,114,128,0.15)', icon: '○' },
}

export function initials(name: string): string {
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
}
