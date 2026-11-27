import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { inTelegram, useBack } from '../lib/tg'

export const C = {
  bg: '#1c1c1e',
  card: '#2c2c2e',
  line: 'rgba(255,255,255,0.06)',
  text: '#ffffff',
  sub: '#8e8e93',
  dim: '#636366',
  accent: '#0a84ff',
  ok: '#30d158',
  warn: '#ffd60a',
  danger: '#ff453a',
}

export function Page({ title, subtitle, back = false, right, children }: { title: string; subtitle?: ReactNode; back?: boolean; right?: ReactNode; children: ReactNode }) {
  useBack(back)
  const navigate = useNavigate()
  return (
    <div style={{ minHeight: '100vh', background: C.bg, paddingBottom: 40 }}>
      <div style={{ padding: '16px 20px 12px', display: 'flex', alignItems: 'center', gap: 12 }}>
        {back && !inTelegram() && (
          <button aria-label="Back" onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: C.accent, fontSize: 22, padding: 0, cursor: 'pointer' }}>
            ‹
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: C.text, letterSpacing: '-0.4px' }}>{title}</h1>
          {subtitle && <div style={{ marginTop: 3, fontSize: 13, color: C.dim }}>{subtitle}</div>}
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}

export function Section({ title, children, style }: { title?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ padding: '0 16px 18px', ...style }}>
      {title && <div style={{ fontSize: 12, color: C.dim, margin: '0 4px 8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{title}</div>}
      {children}
    </section>
  )
}

export function Card({ children, style, onClick }: { children: ReactNode; style?: CSSProperties; onClick?: () => void }) {
  return (
    <div onClick={onClick} style={{ background: C.card, borderRadius: 14, padding: '12px 14px', border: `1px solid ${C.line}`, cursor: onClick ? 'pointer' : undefined, ...style }}>
      {children}
    </div>
  )
}

type Kind = 'primary' | 'secondary' | 'danger' | 'ok'
export function Button({ children, onClick, kind = 'secondary', disabled, style }: { children: ReactNode; onClick?: () => void; kind?: Kind; disabled?: boolean; style?: CSSProperties }) {
  const bg = { primary: C.accent, secondary: C.card, danger: 'rgba(255,69,58,0.15)', ok: 'rgba(48,209,88,0.15)' }[kind]
  const fg = { primary: '#fff', secondary: C.text, danger: C.danger, ok: C.ok }[kind]
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        padding: '13px',
        background: bg,
        color: fg,
        border: kind === 'secondary' ? `1px solid rgba(255,255,255,0.1)` : 'none',
        borderRadius: 12,
        fontSize: 15,
        fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        ...style,
      }}
    >
      {children}
    </button>
  )
}

export function Empty({ icon, title, text }: { icon: string; title: string; text?: string }) {
  return (
    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 38, marginBottom: 10 }}>{icon}</div>
      <div style={{ fontSize: 16, fontWeight: 600, color: C.text, marginBottom: 6 }}>{title}</div>
      {text && <div style={{ fontSize: 14, color: C.dim, lineHeight: 1.45 }}>{text}</div>}
    </div>
  )
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Section>
      <Card style={{ borderColor: 'rgba(255,69,58,0.4)' }}>
        <div style={{ color: C.danger, fontSize: 14, marginBottom: onRetry ? 10 : 0 }}>{error}</div>
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
      </Card>
    </Section>
  )
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <Section>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="shimmer" style={{ height: 64, borderRadius: 14, marginBottom: 10 }} />
      ))}
    </Section>
  )
}

export function Bullets({ items, empty = 'Nothing' }: { items: string[]; empty?: string }) {
  if (!items.length) return <div style={{ fontSize: 14, color: C.dim }}>{empty}</div>
  return (
    <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {items.map((t, i) => (
        <li key={i} style={{ fontSize: 14, color: '#e5e5ea', lineHeight: 1.4 }}>
          {t}
        </li>
      ))}
    </ul>
  )
}
