import { BADGE_CONFIG } from '../lib/badges'
import type { Folder } from '../types'
import Avatar from './Avatar'

interface Props {
  folder: Folder
  onClick?: () => void
  selected?: boolean
  onLongPress?: () => void
}

function formatDateRange(start: string, end: string): string {
  const s = new Date(start)
  const e = new Date(end)
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return s.toDateString() === e.toDateString() ? fmt(s) : `${fmt(s)} – ${fmt(e)}`
}

export default function FolderCard({ folder, onClick, selected, onLongPress }: Props) {
  const previewPeople = folder.people.slice(0, 4)
  const overflow = folder.people.length - 4

  let pressTimer: ReturnType<typeof setTimeout>

  const handleTouchStart = () => {
    pressTimer = setTimeout(() => onLongPress?.(), 500)
  }
  const handleTouchEnd = () => clearTimeout(pressTimer)

  return (
    <div
      onClick={onClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchEnd}
      style={{
        background: selected ? 'rgba(10,132,255,0.12)' : '#2c2c2e',
        border: `1px solid ${selected ? '#0a84ff' : 'rgba(255,255,255,0.06)'}`,
        borderRadius: 16,
        padding: 16,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        position: 'relative',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* Selection checkmark */}
      {selected && (
        <div style={{
          position: 'absolute', top: 10, right: 10,
          width: 22, height: 22, borderRadius: '50%',
          background: '#0a84ff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, color: '#fff',
        }}>
          ✓
        </div>
      )}

      {/* Folder name */}
      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color: '#fff', marginBottom: 3 }}>
          {folder.name}
        </div>
        <div style={{ fontSize: 12, color: '#636366' }}>
          {formatDateRange(folder.date_start, folder.date_end)}
        </div>
      </div>

      {/* Avatar stack + count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex' }}>
          {previewPeople.map((p, i) => (
            <div key={p.id} style={{ marginLeft: i === 0 ? 0 : -8, zIndex: previewPeople.length - i }}>
              <Avatar name={p.name} role={p.role_badge} size={28} avatarUrl={p.avatar_url} />
            </div>
          ))}
          {overflow > 0 && (
            <div style={{
              marginLeft: -8, zIndex: 0,
              width: 28, height: 28, borderRadius: '50%',
              background: '#3a3a3c',
              border: '1.5px solid #2c2c2e',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 10, color: '#8e8e93', fontWeight: 600,
            }}>
              +{overflow}
            </div>
          )}
        </div>

        <span style={{ fontSize: 12, color: '#8e8e93' }}>
          {folder.people.length} {folder.people.length === 1 ? 'person' : 'people'}
        </span>
      </div>

      {/* Role badge preview dots */}
      <div style={{ display: 'flex', gap: 4 }}>
        {[...new Set(folder.people.map(p => p.role_badge))].map(role => (
          <div key={role} style={{
            width: 6, height: 6, borderRadius: '50%',
            background: BADGE_CONFIG[role].color,
          }} />
        ))}
      </div>
    </div>
  )
}
