import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'
import { Button, C, Card, ErrorBox, Loading, Page, Section } from '../components/ui'
import { api } from '../lib/api'
import { inTelegram, openLink, shareInline } from '../lib/tg'
import type { Me } from '../types'

export default function MePage() {
  const navigate = useNavigate()
  const [me, setMe] = useState<Me | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    api
      .me()
      .then(async (m) => {
        setMe(m)
        // The QR opens the public Glass Status page: live mic state, "please don't", and Connect on Telegram.
        setQr(await QRCode.toDataURL(m.status_url, { margin: 1, width: 520, color: { dark: '#000000', light: '#ffffff' } }))
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  const copy = async (text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => undefined)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Page title="My QR" subtitle={me ? `${me.name}${me.username ? ` · @${me.username}` : ''}` : ' '} back>
      {error && <ErrorBox error={error} />}
      {!me && !error && <Loading rows={3} />}
      {me && (
        <>
          <Section>
            <Card style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 18 }}>
              {qr ? <img src={qr} alt="Your Recall QR" style={{ width: 230, height: 230, borderRadius: 12, background: '#fff' }} /> : <div className="shimmer" style={{ width: 230, height: 230, borderRadius: 12 }} />}
              <div style={{ fontSize: 14, color: '#e5e5ea', textAlign: 'center', lineHeight: 1.45 }}>
                Anyone who scans this sees whether your mic is on, can ask you not to note them, and can connect with you on Telegram.
              </div>
              <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                <Button onClick={() => openLink(me.status_url)}>Open status page</Button>
                <Button onClick={() => copy(me.connect_url)}>{copied ? 'Copied ✓' : 'Copy connect link'}</Button>
              </div>
              {inTelegram() && (
                <Button kind="primary" onClick={() => shareInline('card')}>
                  Send my card in a chat
                </Button>
              )}
            </Card>
          </Section>

          <Section title="Google Calendar">
            <Card>
              {me.google_connected ? (
                <div style={{ fontSize: 14, color: C.ok }}>✓ Connected{me.google_email ? ` · ${me.google_email}` : ''}{me.demo ? ' (demo calendar)' : ''}</div>
              ) : (
                <>
                  <div style={{ fontSize: 14, color: '#e5e5ea', marginBottom: 10 }}>Connect so the glasses can show your next meeting and move it for you.</div>
                  {me.google_connect_url ? <Button kind="primary" onClick={() => openLink(me.google_connect_url!)}>Connect Google Calendar</Button> : <div style={{ fontSize: 13, color: C.dim }}>Google sign-in isn’t set up on this server yet.</div>}
                </>
              )}
            </Card>
          </Section>

          <Section title="Consent log">
            <Card>
              <div style={{ fontSize: 14, color: me.ledger.ok ? C.ok : C.danger }}>
                {me.ledger.ok ? `✓ ${me.ledger.entries} ${me.ledger.entries === 1 ? 'entry' : 'entries'} · chain verified` : `✗ Chain broken at entry ${me.ledger.brokenAt}`}
              </div>
              <div style={{ fontSize: 12, color: C.dim, marginTop: 4, lineHeight: 1.4 }}>
                Every capture, “please don’t”, saved note, receipt and calendar change is appended to a tamper-evident hash chain. It never contains what was said.
              </div>
            </Card>
          </Section>

          <Section>
            <Button onClick={() => navigate('/remembers-me')}>👀 Who remembers me</Button>
          </Section>
        </>
      )}
    </Page>
  )
}
