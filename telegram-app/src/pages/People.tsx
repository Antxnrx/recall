import { useEffect, useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { api } from '../lib/api'
import type { Person, PersonDetail, RoleBadge } from '../types'
import { BADGE_CONFIG } from '../lib/badges'
import PlayerCard from '../components/PlayerCard'
import CardDetail from '../components/CardDetail'
import ZoneRadar from '../components/ZoneRadar'

const ALL_ROLES: RoleBadge[] = ['Builder', 'Trader', 'Creator', 'Investor', 'Protocol', 'Other']

const ZONE_DIRECTION = ['⬆ Ahead', '↗ Right-Ahead', '➡ Right', '⬇ Behind', '⬅ Left', '↖ Left-Ahead']

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([])
  const [zoneMap, setZoneMap] = useState<Map<string, number>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<RoleBadge | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [selected, setSelected] = useState<PersonDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  function load() {
    setLoading(true)
    setError(null)
    Promise.all([api.people.list(), api.zones.list()])
      .then(([ppl, zones]) => {
        setPeople(ppl)
        const map = new Map<string, number>()
        zones.forEach(z => map.set(z.people.id, z.zone_index))
        setZoneMap(map)
      })
      .catch(() => setError('Failed to load contacts'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  async function handleOpenCard(personId: string) {
    WebApp.HapticFeedback.impactOccurred('light')
    const detail = await api.people.get(personId)
    setSelected(detail)
    setDetailOpen(true)
  }

  const roles = [...new Set(people.map(p => p.role_badge))]

  let displayed = filter ? people.filter(p => p.role_badge === filter) : people
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase()
    displayed = displayed.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.telegram_username?.toLowerCase().includes(q) ||
      p.topics.some(t => t.toLowerCase().includes(q))
    )
  }

  const zoneEntries = Array.from(zoneMap.entries())
    .map(([personId, zoneIndex]) => {
      const person = people.find(p => p.id === personId)
      return person ? { zone_index: zoneIndex, person } : null
    })
    .filter(Boolean) as Array<{ zone_index: number; person: Person }>

  return (
    <div style={{ minHeight: '100vh', background: '#1c1c1e', paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ padding: '16px 20px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#fff', letterSpacing: '-0.5px' }}>
              People
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#636366' }}>
              {loading ? 'Loading…' : searchQuery
                ? `${displayed.length} result${displayed.length !== 1 ? 's' : ''}`
                : `${people.length} contact${people.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <button
            onClick={() => {
              WebApp.HapticFeedback.impactOccurred('light')
              setSearchOpen(v => !v)
              if (searchOpen) setSearchQuery('')
            }}
            style={{
              width: 32, height: 32, borderRadius: '50%',
              background: searchOpen ? '#0a84ff' : '#2c2c2e',
              border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 15, cursor: 'pointer', color: searchOpen ? '#fff' : '#8e8e93',
              transition: 'all 0.15s',
            }}
          >
            🔍
          </button>
        </div>

        {searchOpen && (
          <div style={{ marginTop: 10 }}>
            <input
              autoFocus
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search people, topics…"
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '10px 14px',
                background: '#2c2c2e', color: '#fff',
                border: '1px solid #3a3a3c', borderRadius: 12,
                fontSize: 15, outline: 'none',
              }}
            />
          </div>
        )}
      </div>

      {/* Radar — only show when zones are assigned and not searching */}
      {!loading && !searchQuery && zoneEntries.length > 0 && (
        <div style={{
          margin: '0 16px 20px',
          background: '#2c2c2e',
          borderRadius: 20,
          padding: '20px 16px 16px',
          border: '1px solid rgba(255,255,255,0.06)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}>
          <ZoneRadar zones={zoneEntries} size={220} />
        </div>
      )}

      {/* Role filter */}
      {!loading && roles.length > 1 && !searchOpen && (
        <div style={{ padding: '0 16px 14px', display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
          <button
            onClick={() => setFilter(null)}
            style={{
              padding: '5px 14px', borderRadius: 20, border: 'none',
              background: !filter ? '#fff' : '#2c2c2e',
              color: !filter ? '#000' : '#8e8e93',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
            }}
          >
            All
          </button>
          {roles.map(role => {
            const b = BADGE_CONFIG[role]
            const active = filter === role
            return (
              <button
                key={role}
                onClick={() => { setFilter(active ? null : role); WebApp.HapticFeedback.selectionChanged() }}
                style={{
                  padding: '5px 14px', borderRadius: 20, border: 'none',
                  background: active ? b.color : '#2c2c2e',
                  color: active ? '#fff' : b.color,
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                }}
              >
                {b.icon} {role}
              </button>
            )
          })}
        </div>
      )}

      {/* Grid */}
      <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{
              height: 160, borderRadius: 16,
              background: 'linear-gradient(90deg, #2c2c2e 25%, #3a3a3c 50%, #2c2c2e 75%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.5s infinite',
            }} />
          ))
        ) : error ? (
          <div style={{ gridColumn: '1/-1', padding: '60px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#fff', marginBottom: 6 }}>{error}</div>
            <button onClick={load} style={{ marginTop: 8, padding: '10px 24px', background: '#0a84ff', color: '#fff', border: 'none', borderRadius: 20, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              Try again
            </button>
          </div>
        ) : displayed.length === 0 ? (
          <div style={{ gridColumn: '1/-1', padding: '60px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>{searchQuery ? '🔍' : '👤'}</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#fff', marginBottom: 6 }}>
              {searchQuery ? 'No results' : 'No contacts yet'}
            </div>
            <div style={{ fontSize: 14, color: '#636366' }}>
              {searchQuery ? `Nothing matches "${searchQuery}"` : 'Meet people with Recall on G2 to build your network'}
            </div>
          </div>
        ) : (
          displayed.map(person => {
            const zoneIndex = zoneMap.get(person.id)
            return (
              <div key={person.id} style={{ position: 'relative' }}>
                {zoneIndex !== undefined && (
                  <div style={{
                    position: 'absolute', top: 8, right: 8, zIndex: 1,
                    background: 'rgba(10,132,255,0.15)',
                    border: '1px solid rgba(10,132,255,0.3)',
                    borderRadius: 8,
                    padding: '2px 6px',
                    fontSize: 10, color: '#0a84ff', fontWeight: 600,
                    letterSpacing: '0.3px',
                  }}>
                    {ZONE_DIRECTION[zoneIndex]}
                  </div>
                )}
                <PlayerCard
                  person={person as any}
                  onClick={() => handleOpenCard(person.id)}
                />
              </div>
            )
          })
        )}
      </div>

      <CardDetail
        person={selected}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onAssignZone={(personId, zoneIndex) => {
          api.zones.assign(zoneIndex, personId)
          setZoneMap(m => new Map(m).set(personId, zoneIndex))
        }}
      />

      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0 }
          100% { background-position: -200% 0 }
        }
      `}</style>
    </div>
  )
}
