import { useEffect, useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Folder } from '../types'
import FolderCard from '../components/FolderCard'
import MergeFlow from '../components/MergeFlow'

export default function Home() {
  const navigate = useNavigate()
  const [folders, setFolders] = useState<Folder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showMerge, setShowMerge] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  function load() {
    setLoading(true)
    setError(null)
    api.folders.list()
      .then(f => setFolders(f))
      .catch(() => setError('Failed to load memories'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    if (selecting) {
      WebApp.BackButton.show()
      WebApp.BackButton.onClick(() => exitSelect())
    } else {
      WebApp.BackButton.hide()
    }
    return () => WebApp.BackButton.hide()
  }, [selecting])

  function exitSelect() {
    setSelecting(false)
    setSelectedIds([])
  }

  function toggleSelect(id: string) {
    WebApp.HapticFeedback.selectionChanged()
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  function handleLongPress(id: string) {
    WebApp.HapticFeedback.impactOccurred('medium')
    setSelecting(true)
    setSelectedIds([id])
  }

  function handleMerged(merged: Folder) {
    setFolders(prev => {
      const without = prev.filter(f => !selectedIds.includes(f.id))
      return [merged, ...without].sort((a, b) =>
        new Date(b.date_end).getTime() - new Date(a.date_end).getTime()
      )
    })
    setShowMerge(false)
    exitSelect()
    WebApp.HapticFeedback.notificationOccurred('success')
  }

  const filtered = searchQuery.trim()
    ? folders.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : folders

  const totalPeople = [...new Map(
    folders.flatMap(f => f.people).map(p => [p.id, p])
  ).values()]

  const roleCounts = totalPeople.reduce<Record<string, number>>((acc, p) => {
    acc[p.role_badge] = (acc[p.role_badge] ?? 0) + 1
    return acc
  }, {})

  return (
    <div style={{ minHeight: '100vh', background: '#1c1c1e', paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ padding: '16px 20px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#fff', letterSpacing: '-0.5px' }}>
              Recall
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#636366' }}>
              {selecting
                ? `${selectedIds.length} selected`
                : searchQuery
                  ? `${filtered.length} result${filtered.length !== 1 ? 's' : ''}`
                  : `${folders.length} memor${folders.length !== 1 ? 'ies' : 'y'}`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {selecting ? (
              <button
                onClick={() => setShowMerge(true)}
                disabled={selectedIds.length < 2}
                style={{
                  padding: '8px 16px',
                  background: selectedIds.length >= 2 ? '#0a84ff' : '#2c2c2e',
                  color: selectedIds.length >= 2 ? '#fff' : '#636366',
                  border: 'none', borderRadius: 20,
                  fontSize: 14, fontWeight: 600, cursor: selectedIds.length >= 2 ? 'pointer' : 'default',
                  transition: 'all 0.15s',
                }}
              >
                Merge {selectedIds.length >= 2 ? `(${selectedIds.length})` : ''}
              </button>
            ) : (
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
            )}
          </div>
        </div>

        {/* Search input */}
        {searchOpen && !selecting && (
          <div style={{ marginTop: 10 }}>
            <input
              autoFocus
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search memories…"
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

      {/* Stats strip */}
      {!loading && !selecting && !searchQuery && totalPeople.length > 0 && (
        <div style={{ padding: '0 16px 14px', display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
          <div style={{
            padding: '6px 14px', borderRadius: 20, background: '#2c2c2e',
            fontSize: 12, color: '#8e8e93', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
          }}>
            {totalPeople.length} people met
          </div>
          {Object.entries(roleCounts).map(([role, count]) => {
            const roleColors: Record<string, { color: string; icon: string }> = { Builder: { color: '#3B82F6', icon: '⬡' }, Trader: { color: '#10B981', icon: '◈' }, Creator: { color: '#F59E0B', icon: '◇' }, Investor: { color: '#8B5CF6', icon: '◆' }, Protocol: { color: '#EC4899', icon: '⬢' }, Other: { color: '#6B7280', icon: '○' } }
            const { color, icon } = roleColors[role] ?? { color: '#6B7280', icon: '○' }
            return (
              <div key={role} style={{
                padding: '6px 12px', borderRadius: 20,
                background: `${color}18`, border: `1px solid ${color}30`,
                fontSize: 12, color, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
              }}>
                {icon} {count} {role}{count !== 1 ? 's' : ''}
              </div>
            )
          })}
        </div>
      )}

      {/* Grid */}
      <div style={{ padding: '4px 16px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{
              height: 130, borderRadius: 16,
              background: 'linear-gradient(90deg, #2c2c2e 25%, #3a3a3c 50%, #2c2c2e 75%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.5s infinite',
            }} />
          ))
        ) : error ? (
          <div style={{ gridColumn: '1/-1', padding: '60px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#fff', marginBottom: 6 }}>{error}</div>
            <button
              onClick={load}
              style={{
                marginTop: 8, padding: '10px 24px',
                background: '#0a84ff', color: '#fff',
                border: 'none', borderRadius: 20,
                fontSize: 14, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ gridColumn: '1/-1', padding: '60px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>{searchQuery ? '🔍' : '📁'}</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#fff', marginBottom: 6 }}>
              {searchQuery ? 'No results' : 'No memories yet'}
            </div>
            <div style={{ fontSize: 14, color: '#636366' }}>
              {searchQuery
                ? `Nothing matches "${searchQuery}"`
                : 'Memories appear after you meet people with Recall on G2'}
            </div>
          </div>
        ) : (
          filtered.map(folder => (
            <FolderCard
              key={folder.id}
              folder={folder}
              selected={selectedIds.includes(folder.id)}
              onClick={() => selecting ? toggleSelect(folder.id) : navigate(`/folder/${folder.id}`, { state: { folder } })}
              onLongPress={() => !selecting && handleLongPress(folder.id)}
            />
          ))
        )}
      </div>

      {showMerge && (
        <MergeFlow
          selectedIds={selectedIds}
          folders={folders}
          onMerge={handleMerged}
          onCancel={() => setShowMerge(false)}
        />
      )}

      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0 }
          100% { background-position: -200% 0 }
        }
      `}</style>
    </div>
  )
}
