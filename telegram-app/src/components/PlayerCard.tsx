import { BADGE_CONFIG } from '../lib/badges'
import { STATUS } from '../lib/format'
import type { Person } from '../types'
import Avatar from './Avatar'

interface Props {
  person: Person
  onClick?: () => void
  selected?: boolean
}

export default function PlayerCard({ person, onClick, selected }: Props) {
  const badge = BADGE_CONFIG[person.role_badge]

  return (
    <div
      onClick={onClick}
      style={{
        background: selected ? `${badge.color}22` : '#2c2c2e',
        border: `1px solid ${selected ? badge.color : 'rgba(255,255,255,0.06)'}`,
        borderRadius: 16,
        padding: '14px 14px 12px',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        minWidth: 0,
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar name={person.name} role={person.role_badge} size={38} avatarUrl={person.avatar_url} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {person.name}
          </div>
          {person.telegram_username && (
            <div style={{ fontSize: 12, color: '#8e8e93', marginTop: 1 }}>
              @{person.telegram_username}
            </div>
          )}
        </div>
      </div>

      {/* Role badge + level */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          background: badge.bg, color: badge.color,
          fontSize: 11, fontWeight: 600,
          padding: '3px 8px', borderRadius: 20,
          letterSpacing: '0.3px',
        }}>
          {badge.icon} {person.role_badge}
        </span>
        {person.linked && <span title="Connected: notes go to them as receipts" style={{ fontSize: 11, color: '#30d158' }}>🤝</span>}
        {person.open_you_owe + person.open_they_owe > 0 && (
          <span style={{ fontSize: 11, color: '#636366' }}>{person.open_you_owe + person.open_they_owe} open</span>
        )}
      </div>

      {/* Topics */}
      {person.topics.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {person.topics.slice(0, 3).map(t => (
            <span key={t} style={{
              fontSize: 11, color: '#8e8e93',
              background: 'rgba(255,255,255,0.05)',
              padding: '2px 7px', borderRadius: 10,
            }}>
              {t}
            </span>
          ))}
        </div>
      )}

      {/* Memory snippet */}
      {person.latest_memory && (
        <div style={{
          fontSize: 12, color: '#636366',
          fontStyle: 'italic',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          borderTop: '1px solid rgba(255,255,255,0.05)',
          paddingTop: 8,
        }}>
          {person.latest_status && <span style={{ color: STATUS[person.latest_status].color, fontStyle: 'normal' }}>{STATUS[person.latest_status].icon} </span>}
          "{person.latest_memory}"
        </div>
      )}
    </div>
  )
}
