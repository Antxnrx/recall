import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { BADGE_CONFIG } from '../lib/badges'
import { day, STATUS, timeAgo } from '../lib/format'
import { haptic, openLink } from '../lib/tg'
import type { PersonDetail, RoleBadge } from '../types'
import Avatar from './Avatar'
import BottomSheet from './BottomSheet'
import { Button, C } from './ui'

interface Props {
  person: PersonDetail | null
  open: boolean
  onClose: () => void
  onChange?: (p: PersonDetail) => void
}

const ROLES = Object.keys(BADGE_CONFIG) as RoleBadge[]
const VIA = { qr: 'Connected by QR', calendar: 'From your calendar', voice: 'From a voice note' }

export default function CardDetail({ person, open, onClose, onChange }: Props) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pickRole, setPickRole] = useState(false)

  if (!person) return null
  const badge = BADGE_CONFIG[person.role_badge]
  const open_ = person.commitments.filter((c) => c.status === 'open')
  const done = person.commitments.filter((c) => c.status === 'done')

  const toggle = async (id: string, status: 'open' | 'done') => {
    haptic.select()
    await api.commitments.setStatus(id, status === 'open' ? 'done' : 'open')
    onChange?.(await api.people.get(person.id))
  }
  const setRole = async (role: RoleBadge) => {
    haptic.select()
    setPickRole(false)
    onChange?.(await api.people.setRole(person.id, role))
  }
  const proposeSameCard = async () => {
    setBusy(true)
    setError(null)
    try {
      const card = await api.people.proposeSameCard(person.id)
      haptic.ok()
      onClose()
      navigate(`/same-card/${card.id}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div style={{ padding: '20px 20px 14px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <Avatar name={person.name} role={person.role_badge} size={56} avatarUrl={person.avatar_url} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{person.name}</div>
          <div style={{ fontSize: 14, color: C.sub, marginTop: 2 }}>{[person.company, person.telegram_username && `@${person.telegram_username}`].filter(Boolean).join(' · ') || person.email}</div>
          <div style={{ fontSize: 12, color: person.linked ? C.ok : C.dim, marginTop: 3 }}>
            {person.linked ? '🤝 Connected · notes go to them as receipts' : `${VIA[person.connected_via]} · notes stay private to you`}
          </div>
        </div>
      </div>

      {person.bio && <div style={{ padding: '0 20px 14px', fontSize: 14, color: '#e5e5ea', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{person.bio}</div>}

      <div style={{ padding: '0 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {(pickRole ? ROLES : [person.role_badge]).map((r) => (
          <button
            key={r}
            onClick={() => (pickRole ? setRole(r) : setPickRole(true))}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: BADGE_CONFIG[r].bg, color: BADGE_CONFIG[r].color, fontSize: 13, fontWeight: 600, padding: '5px 12px', borderRadius: 20, border: r === person.role_badge && pickRole ? `1px solid ${BADGE_CONFIG[r].color}` : 'none', cursor: 'pointer' }}
          >
            {BADGE_CONFIG[r].icon} {r}
          </button>
        ))}
        {!pickRole && <span style={{ fontSize: 12, color: C.dim, alignSelf: 'center' }}>tap to change</span>}
      </div>

      {open_.length + done.length > 0 && (
        <div style={{ padding: '0 20px 16px' }}>
          <Label>Promises</Label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[...open_, ...done].map((c) => (
              <label key={c.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: C.card, borderRadius: 12, padding: '10px 12px', cursor: 'pointer' }}>
                <input type="checkbox" checked={c.status === 'done'} onChange={() => toggle(c.id, c.status === 'done' ? 'done' : 'open')} style={{ marginTop: 3, accentColor: C.ok }} />
                <div style={{ fontSize: 14, color: c.status === 'done' ? C.dim : '#e5e5ea', textDecoration: c.status === 'done' ? 'line-through' : 'none', lineHeight: 1.4 }}>
                  <b style={{ color: c.who === 'me' ? badge.color : C.sub, fontWeight: 600 }}>{c.who === 'me' ? 'You owe' : 'They owe'}</b> {c.what}
                  {c.due_at && <span style={{ color: C.dim }}> · {day(c.due_at)}</span>}
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      <div style={{ padding: '0 20px 16px' }}>
        <Label>Notes</Label>
        {person.memories.length === 0 && person.removed_count === 0 && <div style={{ fontSize: 14, color: C.dim }}>No notes yet. Hold the G2 touchpad near them to dictate one.</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {person.memories.map((m) => {
            const s = STATUS[m.consent_status]
            return (
              <div key={m.id} style={{ background: C.card, borderRadius: 12, padding: '10px 12px', borderLeft: `2px solid ${s.color}` }}>
                <div style={{ fontSize: 14, color: '#e5e5ea', lineHeight: 1.4 }}>{m.content}</div>
                <div style={{ fontSize: 11, color: C.dim, marginTop: 5 }}>
                  <span style={{ color: s.color }}>
                    {s.icon} {m.consent_status === 'edited' && m.edited_by_name ? `Corrected by ${m.edited_by_name}` : s.label}
                  </span>{' '}
                  · {timeAgo(m.captured_at)}
                </div>
              </div>
            )
          })}
          {person.removed_count > 0 && (
            <div style={{ fontSize: 13, color: C.dim, padding: '4px 2px' }}>
              🗑 {person.removed_count} note{person.removed_count > 1 ? 's' : ''} removed at {person.name.split(' ')[0]}’s request
            </div>
          )}
        </div>
      </div>

      <div style={{ padding: '4px 20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {error && <div style={{ color: C.danger, fontSize: 13 }}>{error}</div>}
        {open_.length > 0 && (
          <Button kind="primary" onClick={proposeSameCard} disabled={busy}>
            {busy ? 'Proposing…' : 'Agree next steps (Same Card)'}
          </Button>
        )}
        {person.telegram_username && <Button onClick={() => openLink(`https://t.me/${person.telegram_username}`)}>Open in Telegram</Button>}
      </div>
    </BottomSheet>
  )
}

function Label({ children }: { children: string }) {
  return <div style={{ fontSize: 12, color: C.dim, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{children}</div>
}
