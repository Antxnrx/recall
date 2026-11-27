import { useCallback, useEffect, useState } from 'react'
import { Bullets, Button, C, Card, Empty, ErrorBox, Loading, Page, Section } from '../components/ui'
import { api } from '../lib/api'
import { day, itemText, STATUS } from '../lib/format'
import { haptic } from '../lib/tg'
import type { RemembersMe } from '../types'

export default function RemembersMePage() {
  const [list, setList] = useState<RemembersMe[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const load = useCallback(() => {
    api.remembersMe.list().then(setList).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  const forget = async (r: RemembersMe) => {
    const res = await api.remembersMe.forget(r.person_id)
    haptic.ok()
    setConfirming(null)
    setDone(`${r.owner_name} no longer keeps anything about you (${res.removed} note${res.removed === 1 ? '' : 's'} deleted).`)
    load()
  }

  return (
    <Page title="Who remembers me" subtitle="Everything other Recall users keep about you" back>
      {error && <ErrorBox error={error} onRetry={load} />}
      {done && (
        <Section>
          <Card style={{ borderColor: 'rgba(48,209,88,0.4)' }}>
            <div style={{ fontSize: 14, color: C.ok }}>🗑 {done}</div>
          </Card>
        </Section>
      )}
      {!list && !error && <Loading />}
      {list && list.length === 0 && <Empty icon="🫥" title="Nobody keeps notes about you" text="When someone you’ve connected with saves a note about you, it shows up here — and in your Telegram first." />}
      {list?.map((r) => (
        <Section key={r.person_id} title={`${r.owner_name}${r.owner_username ? ` · @${r.owner_username}` : ''}`}>
          <Card>
            <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Connected {day(r.connected_at)}</div>
            {r.memories.length === 0 ? (
              <div style={{ fontSize: 14, color: C.dim, marginBottom: 10 }}>No notes about you.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {r.memories.map((m) => (
                  <div key={m.id} style={{ borderLeft: `2px solid ${STATUS[m.consent_status].color}`, paddingLeft: 10 }}>
                    <div style={{ fontSize: 14, color: '#e5e5ea', lineHeight: 1.4 }}>{m.content}</div>
                    <div style={{ fontSize: 11, color: STATUS[m.consent_status].color, marginTop: 3 }}>
                      {m.consent_status === 'pending' ? '○ Waiting for you (see the receipt in Telegram)' : m.consent_status === 'approved' ? '✓ You approved' : m.consent_status === 'edited' ? '✎ You corrected it' : '🔒 Saved before you connected'}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {(r.they_owe_you.length > 0 || r.you_owe_them.length > 0) && (
              <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
                {r.they_owe_you.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, color: C.sub, marginBottom: 4 }}>{r.owner_name.split(' ')[0]} owes you</div>
                    <Bullets items={r.they_owe_you.map(itemText)} />
                  </div>
                )}
                {r.you_owe_them.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, color: C.sub, marginBottom: 4 }}>You owe {r.owner_name.split(' ')[0]}</div>
                    <Bullets items={r.you_owe_them.map(itemText)} />
                  </div>
                )}
              </div>
            )}
            {confirming === r.person_id ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <Button kind="danger" onClick={() => forget(r)}>Delete everything</Button>
                <Button onClick={() => setConfirming(null)}>Cancel</Button>
              </div>
            ) : (
              <Button
                kind="danger"
                onClick={() => {
                  haptic.warn()
                  setConfirming(r.person_id)
                }}
              >
                Forget me
              </Button>
            )}
          </Card>
        </Section>
      ))}
    </Page>
  )
}
