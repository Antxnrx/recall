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
  const [filter, setFilter] = useState<RoleBadge | null>(null)
  const [selected, setSelected] = useState<PersonDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState('')

  useEffect(() => {
    WebApp.BackButton.show()
    WebApp.BackButton.onClick(() => navigate(-1))
    return () => WebApp.BackButton.hide()
  }, [navigate])

  if (!folder) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <div style={{ color: '#636366' }}>Loading…</div>
    </div>
  )

  const roles = [...new Set(folder.people.map(p => p.role_badge))]
  const filtered = filter ? folder.people.filter(p => p.role_badge === filter) : folder.people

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
            <div>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#fff', letterSpacing: '-0.3px' }}>
                {folder.name}
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: 13, color: '#636366' }}>
                {formatDateRange(folder.date_start, folder.date_end)} · {folder.people.length} people
              </p>
            </div>
            <button
              onClick={() => { setRenaming(true); setNewName(folder.name); WebApp.HapticFeedback.impactOccurred('light') }}
              style={{ padding: '6px 12px', background: '#2c2c2e', color: '#8e8e93', border: 'none', borderRadius: 10, fontSize: 13, cursor: 'pointer', marginTop: 2 }}
            >
              Rename
            </button>
          </div>
        )}
      </div>

      {/* Role filter chips */}
      {roles.length > 1 && (
        <div style={{ padding: '0 16px 14px', display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
          <button
            onClick={() => setFilter(null)}
            style={{
              padding: '5px 14px', borderRadius: 20, border: 'none',
              background: !filter ? '#fff' : '#2c2c2e',
              color: !filter ? '#000' : '#8e8e93',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
              flexShrink: 0,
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
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                  flexShrink: 0,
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
        {filtered.length === 0 ? (
          <div style={{ gridColumn: '1/-1', padding: '40px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#636366' }}>No {filter} in this memory</div>
          </div>
        ) : (
          filtered.map(person => (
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
        onAssignZone={(personId) => api.zones.assign(0, personId)}
      />
    </div>
  )
}
