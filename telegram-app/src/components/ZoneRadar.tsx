import { BADGE_CONFIG, initials } from '../lib/badges'
import type { Person } from '../types'

interface ZoneEntry {
  zone_index: number
  person: Person
}

interface Props {
  zones: ZoneEntry[]
  size?: number
}

const ZONE_LABELS = ['Ahead', 'Right-Ahead', 'Right', 'Behind', 'Left', 'Left-Ahead']
const ZONE_ARROWS = ['↑', '↗', '→', '↓', '←', '↖']

function zoneAngle(index: number): number {
  return (-90 + index * 60) * (Math.PI / 180)
}

export default function ZoneRadar({ zones, size = 220 }: Props) {
  const cx = size / 2
  const cy = size / 2
  const r = size * 0.38
  const avatarR = size * 0.44

  const zoneMap = new Map<number, Person>()
  zones.forEach(z => zoneMap.set(z.zone_index, z.person))

  const spokes = Array.from({ length: 6 }, (_, i) => {
    const angle = zoneAngle(i)
    return {
      index: i,
      x1: cx,
      y1: cy,
      x2: cx + r * Math.cos(angle),
      y2: cy + r * Math.sin(angle),
      labelX: cx + (r + 18) * Math.cos(angle),
      labelY: cy + (r + 18) * Math.sin(angle),
      avatarX: cx + avatarR * Math.cos(angle),
      avatarY: cy + avatarR * Math.sin(angle),
      person: zoneMap.get(i),
    }
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ fontSize: 11, color: '#636366', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 4 }}>
        G2 Spatial Map
      </div>
      <svg width={size} height={size} style={{ overflow: 'visible' }}>
        <defs>
          <radialGradient id="radarGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0a84ff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0a84ff" stopOpacity="0" />
          </radialGradient>
          <style>{`
            @keyframes radarSweep {
              from { transform: rotate(0deg); transform-origin: ${cx}px ${cy}px; }
              to   { transform: rotate(360deg); transform-origin: ${cx}px ${cy}px; }
            }
            .radar-sweep {
              animation: radarSweep 4s linear infinite;
              transform-origin: ${cx}px ${cy}px;
            }
          `}</style>
        </defs>

        {/* Rings */}
        {[0.3, 0.6, 1].map((scale, i) => (
          <circle
            key={i}
            cx={cx} cy={cy} r={r * scale}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={0.04 + i * 0.02}
            strokeWidth={1}
          />
        ))}

        {/* Radar fill */}
        <circle cx={cx} cy={cy} r={r} fill="url(#radarGrad)" />

        {/* Spokes */}
        {spokes.map(s => (
          <line
            key={s.index}
            x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}
            stroke="#ffffff" strokeOpacity={0.07} strokeWidth={1}
            strokeDasharray="3 4"
          />
        ))}

        {/* Sweep line */}
        <g className="radar-sweep">
          <line
            x1={cx} y1={cy}
            x2={cx + r} y2={cy}
            stroke="#0a84ff" strokeOpacity={0.4} strokeWidth={1.5}
          />
          <path
            d={`M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 0 ${cx + r * Math.cos(-60 * Math.PI / 180)} ${cy + r * Math.sin(-60 * Math.PI / 180)} Z`}
            fill="#0a84ff" fillOpacity={0.04}
          />
        </g>

        {/* Center dot */}
        <circle cx={cx} cy={cy} r={3} fill="#0a84ff" fillOpacity={0.8} />

        {/* Zone labels (empty zones) */}
        {spokes.map(s => !s.person && (
          <text
            key={`lbl-${s.index}`}
            x={s.labelX} y={s.labelY}
            textAnchor="middle" dominantBaseline="middle"
            fill="#ffffff" fillOpacity={0.15}
            fontSize={8}
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {ZONE_ARROWS[s.index]}
          </text>
        ))}

        {/* Person avatars */}
        {spokes.map(s => {
          if (!s.person) return null
          const badge = BADGE_CONFIG[s.person.role_badge]
          const aSize = 20
          return (
            <g key={`avatar-${s.index}`}>
              <circle
                cx={s.avatarX} cy={s.avatarY} r={aSize / 2 + 3}
                fill={badge.color} fillOpacity={0.15}
                stroke={badge.color} strokeOpacity={0.5} strokeWidth={1}
              />
              <text
                x={s.avatarX} y={s.avatarY}
                textAnchor="middle" dominantBaseline="middle"
                fill={badge.color}
                fontSize={9}
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {initials(s.person.name)}
              </text>
            </g>
          )
        })}
      </svg>

      {/* Legend */}
      {zones.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: size }}>
          {zones.map(z => {
            const badge = BADGE_CONFIG[z.person.role_badge]
            return (
              <div key={z.zone_index} style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 11, color: '#8e8e93',
              }}>
                <span style={{ color: badge.color }}>{ZONE_ARROWS[z.zone_index]}</span>
                <span>{z.person.name.split(' ')[0]}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
