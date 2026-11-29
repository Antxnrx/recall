import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bullets, Button, C, Card, ErrorBox, Loading, Page, Section } from '../components/ui'
import { api } from '../lib/api'
import { itemText, shareUrl } from '../lib/format'
import { haptic, inTelegram, openLink, shareInline } from '../lib/tg'
import type { SameCard } from '../types'

export default function SameCardPage() {
  const { id } = useParams<{ id: string }>()
  const [card, setCard] = useState<SameCard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    api.sameCards.get(id!).then(setCard).catch((e: Error) => setError(e.message))
  }, [id])

  const lock = async () => {
    setBusy(true)
    try {
      setCard(await api.sameCards.lock(id!))
      haptic.ok()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const other = card?.other_name.split(' ')[0] ?? ''

  return (
    <Page title="Same Card" subtitle={card ? `Next steps with ${card.other_name}` : ' '} back>
      {error && <ErrorBox error={error} />}
      {!card && !error && <Loading rows={2} />}
      {card && (
        <>
          <Section>
            <Card>
              <div style={{ fontSize: 12, color: C.sub, marginBottom: 6 }}>You</div>
              <Bullets items={card.you_owe.map(itemText)} />
              <div style={{ fontSize: 12, color: C.sub, margin: '14px 0 6px' }}>{other}</div>
              <Bullets items={card.they_owe.map(itemText)} />
            </Card>
          </Section>
          <Section>
            {card.status === 'locked' ? (
              <Card style={{ borderColor: 'rgba(48,209,88,0.4)' }}>
                <div style={{ fontSize: 15, color: C.ok, fontWeight: 600 }}>🔒 Locked by both of you</div>
                {card.follow_up && (
                  <>
                    <div style={{ fontSize: 12, color: C.dim, margin: '10px 0 6px' }}>Your follow-up, ready to send as you:</div>
                    <div style={{ fontSize: 14, color: '#e5e5ea', lineHeight: 1.45, whiteSpace: 'pre-wrap', marginBottom: 12 }}>{card.follow_up}</div>
                    <Button kind="primary" onClick={() => openLink(shareUrl(card.follow_up!, window.location.origin))}>
                      Share
                    </Button>
                  </>
                )}
              </Card>
            ) : card.locked_by_you ? (
              <Card>
                <div style={{ fontSize: 14, color: C.ok }}>🔒 You locked it.</div>
                <div style={{ fontSize: 13, color: C.dim, marginTop: 4 }}>Waiting for {other}. You’ll both get a follow-up to send when they lock.</div>
              </Card>
            ) : (
              <>
                <Button kind="primary" disabled={busy} onClick={lock}>
                  {busy ? 'Locking…' : '🔒 Lock — that’s what we agreed'}
                </Button>
                {card.locked_by_them && <div style={{ fontSize: 13, color: C.sub, margin: '8px 4px 0' }}>{other} already locked it.</div>}
              </>
            )}
          </Section>
          {card.link && card.status !== 'locked' && (
            <Section title={`${other} isn’t on Recall`}>
              <Card>
                <div style={{ fontSize: 13, color: C.dim, marginBottom: 10 }}>Send them this link: they can see and lock the card in any browser, no account needed.</div>
                <Button
                  onClick={async () => {
                    await navigator.clipboard?.writeText(card.link!).catch(() => undefined)
                    setCopied(true)
                  }}
                >
                  {copied ? 'Copied ✓' : 'Copy link'}
                </Button>
                {inTelegram() && (
                  <div style={{ marginTop: 8 }}>
                    <Button kind="primary" onClick={() => shareInline(other)}>
                      Send to {other} in Telegram
                    </Button>
                  </div>
                )}
              </Card>
            </Section>
          )}
        </>
      )}
    </Page>
  )
}
