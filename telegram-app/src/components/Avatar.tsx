import { BADGE_CONFIG, initials } from '../lib/badges'
import type { RoleBadge } from '../types'

interface Props {
  name: string
  role: RoleBadge
  size?: number
  avatarUrl?: string
}

export default function Avatar({ name, role, size = 40, avatarUrl }: Props) {
  const { color } = BADGE_CONFIG[role]

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }}
      />
    )
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `${color}22`,
        border: `1.5px solid ${color}55`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size * 0.36,
        fontWeight: 600,
        color,
        flexShrink: 0,
        letterSpacing: '-0.5px',
      }}
    >
      {initials(name)}
    </div>
  )
}
