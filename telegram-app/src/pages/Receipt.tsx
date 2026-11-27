import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bullets, Button, C, Card, ErrorBox, Loading, Page, Section } from '../components/ui'
import { api } from '../lib/api'
import { itemText, timeAgo } from '../lib/format'
import { haptic } from '../lib/tg'
import type { Receipt } from '../types'

const MAX = 500

/** Opened from the receipt's "Edit" button in Telegram: the subject reviews, corrects or deletes a note about them. */
export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>()
  const [r, setR] = useState<Receipt | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    api.receipts
      .get(id!)
      .then((x) => {
        setR(x)
        setText(x.content ?? '')
      })
      .catch((e: Error) => setError(e.message))
  }, [id])

  const act = async (fn: () => Promise<Receipt>) => {
    setBusy(true)
    setError(null)
    try {
      const next = await fn()
      setR(next)
      setText(next.content ?? '')
      haptic.ok()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  const owner = r?.owner_name.split(' ')[0] ?? ''
  const changed = r?.content != null && text.trim() !== r.content

  return (
    <Page title="A note about you" subtitle={r ? `Saved by ${r.owner_name} · ${timeAgo(r.sent_at)}` : ' '} back>
      {error && <ErrorBox error={error} />}
      {!r && !error && <Loading rows={2} />}
      {r && r.status === 'deleted' && (
        <Section>
          <Card>
            <div style={{ fontSize: 15, color: C.ok }}>🗑 Deleted for good.</div>
            <div style={{ fontSize: 13, color: C.dim, marginTop: 6 }}>The note and its promises no longer exist anywhere in Recall. {owner} only sees that a note was removed at your request.</div>
          </Card>
        </Section>
      )}
      {r && r.status !== 'deleted' && (
        <>
          <Section title="What they saved">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX))}
              rows={4}
              style={{ width: '100%', padding: '12px 14px', background: C.card, color: C.text, border: `1px solid ${changed ? C.accent : C.line}`, borderRadius: 12, fontSize: 15, lineHeight: 1.45, resize: 'vertical', outline: 'none' }}
            />
            <div style={{ fontSize: 12, color: C.dim, margin: '6px 4px 0', display: 'flex', justifyContent: 'space-between' }}>
              <span>{r.status === 'approved' ? '✓ You approved this' : r.status === 'edited' ? '✎ You corrected this' : 'Edit the text to correct it'}</span>
              <span>
                {text.length}/{MAX}
              </span>
            </div>
          </Section>
          {(r.they_owe_you.length > 0 || r.you_owe_them.length > 0) && (
            <Section title="Promises">
              <Card>
                {r.they_owe_you.length > 0 && (
                  <div style={{ marginBottom: r.you_owe_them.length ? 10 : 0 }}>
                    <div style={{ fontSize: 12, color: C.sub, marginBottom: 4 }}>{owner} owes you</div>
                    <Bullets items={r.they_owe_you.map(itemText)} />
                  </div>
                )}
                {r.you_owe_them.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, color: C.sub, marginBottom: 4 }}>You owe {owner}</div>
                    <Bullets items={r.you_owe_them.map(itemText)} />
                  </div>
                )}
              </Card>
            </Section>
          )}
          <Section>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {changed ? (
                <Button kind="primary" disabled={busy || !text.trim()} onClick={() => act(() => api.receipts.edit(r.id, text))}>
                  Save my correction
                </Button>
              ) : (
                r.status === 'sent' && (
                  <Button kind="ok" disabled={busy} onClick={() => act(() => api.receipts.approve(r.id))}>
                    ✓ Looks right, approve
                  </Button>
                )
              )}
              {confirmDelete ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button kind="danger" disabled={busy} onClick={() => act(() => api.receipts.remove(r.id))}>
                    Delete for good
                  </Button>
                  <Button onClick={() => setConfirmDelete(false)}>Keep</Button>
                </div>
              ) : (
                <Button
                  kind="danger"
                  onClick={() => {
                    haptic.warn()
                    setConfirmDelete(true)
                  }}
                >
                  🗑 Delete this note
                </Button>
              )}
            </div>
            <div style={{ fontSize: 12, color: C.dim, margin: '12px 4px 0', lineHeight: 1.45 }}>It’s about you, so it’s your call. {owner} sees what you choose: approved, corrected by you, or removed at your request.</div>
          </Section>
        </>
      )}
    </Page>
  )
}
