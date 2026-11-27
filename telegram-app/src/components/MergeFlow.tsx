import { useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { api } from '../lib/api'
import type { Folder } from '../types'

interface Props {
  selectedIds: string[]
  folders: Folder[]
  onMerge: (merged: Folder) => void
  onCancel: () => void
}

export default function MergeFlow({ selectedIds, folders, onMerge, onCancel }: Props) {
  const [step, setStep] = useState<'confirm' | 'naming' | 'merging'>('confirm')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const selected = folders.filter(f => selectedIds.includes(f.id))

  const handleNext = () => {
    WebApp.HapticFeedback.impactOccurred('medium')
    setStep('naming')
  }

  const handleMerge = async () => {
    if (!name.trim()) { setError('Enter a name'); return }
    setStep('merging')
    WebApp.HapticFeedback.notificationOccurred('success')
    try {
      const merged = await api.folders.merge(selectedIds, name.trim())
      onMerge(merged)
    } catch {
      setError('Merge failed — try again')
      setStep('naming')
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
    }}>
      <div onClick={onCancel} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />

      <div style={{
        position: 'relative', zIndex: 1,
        background: '#1c1c1e',
        borderRadius: '20px 20px 0 0',
        padding: '20px 20px calc(20px + env(safe-area-inset-bottom, 0px))',
        animation: 'slideUp 0.25s ease',
      }}>
        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: '#3a3a3c' }} />
        </div>

        {step === 'merging' ? (
          <div style={{ textAlign: 'center', padding: '20px 0 10px' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⟳</div>
            <div style={{ fontSize: 16, color: '#fff', fontWeight: 600 }}>Merging…</div>
          </div>
        ) : step === 'naming' ? (
          <>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#fff', marginBottom: 6 }}>Name this memory</div>
            <div style={{ fontSize: 14, color: '#8e8e93', marginBottom: 20 }}>
              Merging {selected.length} folders · {selected.reduce((n, f) => n + f.people.length, 0)} people
            </div>
            <input
              autoFocus
              value={name}
              onChange={e => { setName(e.target.value); setError('') }}
              placeholder='e.g. ETHIndia 2026'
              style={{
                width: '100%', padding: '13px 14px',
                background: '#2c2c2e',
                border: `1px solid ${error ? '#ff453a' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: 12, color: '#fff', fontSize: 16,
                outline: 'none', boxSizing: 'border-box',
              }}
              onKeyDown={e => e.key === 'Enter' && handleMerge()}
            />
            {error && <div style={{ fontSize: 12, color: '#ff453a', marginTop: 6 }}>{error}</div>}
            <button
              onClick={handleMerge}
              style={{
                width: '100%', marginTop: 14, padding: '13px',
                background: '#0a84ff', color: '#fff',
                border: 'none', borderRadius: 12,
                fontSize: 15, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Merge & Save
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#fff', marginBottom: 6 }}>
              Merge {selected.length} folders?
            </div>
            <div style={{ fontSize: 14, color: '#8e8e93', marginBottom: 16 }}>
              People who appear in multiple folders will be unified into one card.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {selected.map(f => (
                <div key={f.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: '#2c2c2e', borderRadius: 10, padding: '10px 14px',
                }}>
                  <span style={{ fontSize: 14, color: '#fff', fontWeight: 500 }}>{f.name}</span>
                  <span style={{ fontSize: 12, color: '#636366' }}>{f.people.length} people</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={onCancel}
                style={{
                  flex: 1, padding: '13px',
                  background: '#2c2c2e', color: '#fff',
                  border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12,
                  fontSize: 15, fontWeight: 600, cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleNext}
                style={{
                  flex: 2, padding: '13px',
                  background: '#0a84ff', color: '#fff',
                  border: 'none', borderRadius: 12,
                  fontSize: 15, fontWeight: 600, cursor: 'pointer',
                }}
              >
                Continue
              </button>
            </div>
          </>
        )}
      </div>

      <style>{`
        @keyframes slideUp { from { transform: translateY(100%) } to { transform: translateY(0) } }
      `}</style>
    </div>
  )
}
