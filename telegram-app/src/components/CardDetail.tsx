import { useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { BADGE_CONFIG } from '../lib/badges'
import type { PersonDetail } from '../types'
import Avatar from './Avatar'
import BottomSheet from './BottomSheet'

interface Props {
  person: PersonDetail | null
  open: boolean
  onClose: () => void
  onAssignZone?: (personId: string) => void
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export default function CardDetail({ person, open, onClose, onAssignZone }: Props) {
  const [zoneAssigned, setZoneAssigned] = useState(false)

  if (!person) return null
  const badge = BADGE_CONFIG[person.role_badge]

  const handleOpenTelegram = () => {
    if (person.telegram_username) {
      WebApp.openTelegramLink(`https://t.me/${person.telegram_username}`)
    }
  }

  const handleAssignZone = () => {
    WebApp.HapticFeedback.impactOccurred('medium')
    onAssignZone?.(person.id)
    setZoneAssigned(true)
    setTimeout(() => setZoneAssigned(false), 2000)
  }

  return (
    <BottomSheet open={open} onClose={onClose}>
      {/* Header */}
      <div style={{ padding: '20px 20px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <Avatar name={person.name} role={person.role_badge} size={56} avatarUrl={person.avatar_url} />
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{person.name}</div>
          {person.telegram_username && (
            <div style={{ fontSize: 14, color: '#8e8e93', marginTop: 2 }}>@{person.telegram_username}</div>
          )}
          {person.mutual_groups.length > 0 && (
            <div style={{ fontSize: 12, color: '#636366', marginTop: 3 }}>
              {person.mutual_groups.length} mutual group{person.mutual_groups.length > 1 ? 's' : ''}
            </div>
          )}
        </div>
      </div>

      {/* Role + Level */}
      <div style={{ padding: '0 20px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          background: badge.bg, color: badge.color,
          fontSize: 13, fontWeight: 600,
          padding: '5px 12px', borderRadius: 20,
        }}>
          {badge.icon} {person.role_badge}
        </span>
        <div style={{ fontSize: 13, color: '#636366' }}>
          Level {person.level} · {person.message_count} messages
        </div>
      </div>

      {/* Topics */}
      {person.topics.length > 0 && (
        <div style={{ padding: '0 20px 16px' }}>
          <div style={{ fontSize: 12, color: '#636366', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Topics</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {person.topics.map(t => (
              <span key={t} style={{
                fontSize: 13, color: badge.color,
                background: badge.bg,
                padding: '4px 10px', borderRadius: 12,
              }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Memories */}
      {person.memories?.length > 0 && (
        <div style={{ padding: '0 20px 16px' }}>
          <div style={{ fontSize: 12, color: '#636366', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Recall memories
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {person.memories.map(m => (
              <div key={m.id} style={{
                background: '#2c2c2e',
                borderRadius: 12,
                padding: '10px 12px',
                borderLeft: `2px solid ${badge.color}`,
              }}>
                <div style={{ fontSize: 13, color: '#e5e5ea', lineHeight: 1.4 }}>"{m.content}"</div>
                <div style={{ fontSize: 11, color: '#636366', marginTop: 5 }}>
                  {m.source === 'voice' ? '🎙' : m.source === 'telegram' ? '💬' : '✏️'} {timeAgo(m.captured_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div style={{ padding: '4px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {person.telegram_username && (
          <button
            onClick={handleOpenTelegram}
            style={{
              width: '100%', padding: '13px',
              background: '#0a84ff', color: '#fff',
              border: 'none', borderRadius: 12,
              fontSize: 15, fontWeight: 600, cursor: 'pointer',
            }}
          >
            Open in Telegram
          </button>
        )}
        <button
          onClick={handleAssignZone}
          style={{
            width: '100%', padding: '13px',
            background: zoneAssigned ? '#1c3a1c' : '#2c2c2e',
            color: zoneAssigned ? '#30d158' : '#fff',
            border: `1px solid ${zoneAssigned ? '#30d158' : 'rgba(255,255,255,0.1)'}`,
            borderRadius: 12,
            fontSize: 15, fontWeight: 600, cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          {zoneAssigned ? '✓ Direction set on G2' : 'Set direction on G2'}
        </button>
      </div>
    </BottomSheet>
  )
}
