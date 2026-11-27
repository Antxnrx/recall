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
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showMerge, setShowMerge] = useState(false)

  useEffect(() => {
    api.folders.list().then(f => { setFolders(f); setLoading(false) })
  }, [])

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

  return (
    <div style={{ minHeight: '100vh', background: '#1c1c1e', paddingBottom: 32 }}>
      {/* Header */}
      <div style={{ padding: '16px 20px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#fff', letterSpacing: '-0.5px' }}>
            Recall
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: '#636366' }}>
            {selecting ? `${selectedIds.length} selected` : `${folders.length} memories`}
          </p>
        </div>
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
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: '#2c2c2e',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 16, color: '#8e8e93', cursor: 'pointer',
          }}>
            ⚙
          </div>
        )}
      </div>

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
        ) : folders.length === 0 ? (
          <div style={{ gridColumn: '1/-1', padding: '60px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📁</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#fff', marginBottom: 6 }}>No memories yet</div>
            <div style={{ fontSize: 14, color: '#636366' }}>Memories appear after you meet people with Recall on G2</div>
          </div>
        ) : (
          folders.map(folder => (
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
