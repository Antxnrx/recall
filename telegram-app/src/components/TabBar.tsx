import { useNavigate, useLocation } from 'react-router-dom'
import WebApp from '@twa-dev/sdk'

export default function TabBar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const tabs = [
    { path: '/',        label: 'Memories', icon: '◫' },
    { path: '/people',  label: 'People',   icon: '◉' },
  ]

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 50,
      background: 'rgba(28,28,30,0.92)',
      backdropFilter: 'blur(20px)',
      borderTop: '1px solid rgba(255,255,255,0.08)',
      display: 'flex',
      paddingBottom: 'env(safe-area-inset-bottom, 0px)',
    }}>
      {tabs.map(tab => {
        const active = pathname === tab.path
        return (
          <button
            key={tab.path}
            onClick={() => {
              if (!active) {
                WebApp.HapticFeedback.selectionChanged()
                navigate(tab.path)
              }
            }}
            style={{
              flex: 1, padding: '10px 0 12px',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
              background: 'none', border: 'none', cursor: 'pointer',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <span style={{
              fontSize: 20, lineHeight: 1,
              color: active ? '#0a84ff' : '#636366',
              transition: 'color 0.15s',
            }}>
              {tab.icon}
            </span>
            <span style={{
              fontSize: 10, fontWeight: 600,
              color: active ? '#0a84ff' : '#636366',
              letterSpacing: '0.3px',
              transition: 'color 0.15s',
            }}>
              {tab.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
