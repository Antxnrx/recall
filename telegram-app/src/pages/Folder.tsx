import { useEffect, useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import type { Folder, PersonDetail, RoleBadge } from '../types'
import { BADGE_CONFIG } from '../lib/badges'
import PlayerCard from '../components/PlayerCard'
import CardDetail from '../components/CardDetail'

const ALL_ROLES: RoleBadge[] = ['Builder', 'Trader', 'Creator', 'Investor', 'Protocol', 'Other']

export default function FolderPage() {
  const { id } = useParams<{ id: string }>()
  const { state } = useLocation()
  const navigate = useNavigate()

  const [folder, setFolder] = useState<Folder | null>(state?.folder ?? null)
  const [loading, setLoading] = useState(!state?.folder)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<RoleBadge | null>(null)
  const [selected, setSelected] = useState<PersonDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    WebApp.BackButton.show()
    WebApp.BackButton.onClick(() => navigate(-1))
    return () => WebApp.BackButton.hide()
  }, [navigate])

  useEffect(() => {
    if (!folder && id) {
      setLoading(true)
      api.folders.list()
        .then(folders => {
          const found = folders.find(f => f.id === id)
          if (found) setFolder(found)
          else setError('Folder not found')
        })
        .catch(() => setError('Failed to load folder'))
        .finally(() => setLoading(false))
    }
  }, [id, folder])

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#1c1c1e', padding: '16px' }}>
      <div style={{ height: 60, borderRadius: 12, background: '#2c2c2e', marginBottom: 16 }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} style={{
            height: 160, borderRadius: 16,
            background: 'linear-gradient(90deg, #2c2c2e 25%, #3a3a3c 50%, #2c2c2e 75%)',
            backgroundSize: '200% 100%',
            animation: 'shimmer 1.5s infinite',
          }} />
        ))}
      </div>
      <style>{`@keyframes shimmer { 0% { background-position: 200% 0 } 100% { background-position: -200% 0 } }`}</style>
    </div>
  )

  if (error || !folder) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#1c1c1e', gap: 12 }}>
      <div style={{ fontSize: 32 }}>⚠️</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>{error ?? 'Something went wrong'}</div>
      <button
        onClick={() => navigate(-1)}
        style={{ padding: '10px 24px', background: '#2c2c2e', color: '#fff', border: 'none', borderRadius: 20, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
      >
        Go back
      </button>
    </div>
  )

  const roles = [...new Set(folder.people.map(p => p.role_badge))]

  let displayed = filter ? folder.people.filter(p => p.role_badge === filter) : folder.people
  if (searchQuery.trim()) {
    displayed = displayed.filter(p =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.telegram_username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.topics.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
    )
  }

  async function handleOpenCard(personId: string) {
    WebApp.HapticFeedback.impactOccurred('light')
    const detail = await api.people.get(personId)
    setSelected(detail)
    setDetailOpen(true)
  }

  async function handleRename() {
    if (!newName.trim()) return
    const updated = await api.folders.rename(folder!.id, newName.trim())
    setFolder(f => f ? { ...f, name: updated.name } : f)
    setRenaming(false)
    WebApp.HapticFeedback.notificationOccurred('success')
  }

  function formatDateRange(start: string, end: string) {
    const s = new Date(start), e = new Date(end)
    const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    return s.toDateString() === e.toDateString() ? fmt(s) : `${fmt(s)} – ${fmt(e)}`
  }

  return (
    <div style={{ minHeight: '100vh', background: '#1c1c1e', paddingBottom: 32 }}>
      {/* Header */}
      <div style={{ padding: '16px 20px 12px' }}>
        {renaming ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              autoFocus
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder={folder.name}
              style={{
                flex: 1, padding: '8px 12px',
                background: '#2c2c2e', color: '#fff',
                border: '1px solid #0a84ff', borderRadius: 10,
                fontSize: 16, outline: 'none',
              }}
              onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setRenaming(false) }}
            />
            <button onClick={handleRename} style={{ color: '#0a84ff', background: 'none', border: 'none', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Save</button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#fff', letterSpacing: '-0.3px' }}>
                {folder.name}
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: 13, color: '#636366' }}>
                {formatDateRange(folder.date_start, folder.date_end)} · {folder.people.length} people
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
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
                  fontSize: 14, cursor: 'pointer', color: searchOpen ? '#fff' : '#8e8e93',
                  transition: 'all 0.15s',
                }}
              >
                🔍
              </button>
              <button
                onClick={() => { setRenaming(true); setNewName(folder.name); WebApp.HapticFeedback.impactOccurred('light') }}
                style={{ padding: '6px 12px', background: '#2c2c2e', color: '#8e8e93', border: 'none', borderRadius: 10, fontSize: 13, cursor: 'pointer' }}
              >
                Rename
              </button>
            </div>
          </div>
        )}

        {/* Search input */}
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

      {/* Role filter chips */}
      {roles.length > 1 && !searchOpen && (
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

      {/* Card grid */}
      <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {displayed.length === 0 ? (
          <div style={{ gridColumn: '1/-1', padding: '40px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>{searchQuery ? '🔍' : '👤'}</div>
            <div style={{ fontSize: 14, color: '#636366' }}>
              {searchQuery
                ? `No results for "${searchQuery}"`
                : filter
                  ? `No ${filter}s in this memory`
                  : 'No people in this folder'}
            </div>
          </div>
        ) : (
          displayed.map(person => (
            <PlayerCard
              key={person.id}
              person={person as PersonDetail}
              onClick={() => handleOpenCard(person.id)}
            />
          ))
        )}
      </div>

      <CardDetail
        person={selected}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onAssignZone={(personId, zoneIndex) => api.zones.assign(zoneIndex, personId)}
      />
    </div>
  )
}
