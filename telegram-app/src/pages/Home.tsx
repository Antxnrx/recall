import { useCallback, useEffect, useState } from 'react'
import WebApp from '@twa-dev/sdk'
import { useNavigate } from 'react-router-dom'
import CardDetail from '../components/CardDetail'
import FolderCard from '../components/FolderCard'
import MergeFlow from '../components/MergeFlow'
import PlayerCard from '../components/PlayerCard'
import { C, Card, Empty, ErrorBox, Loading, Page, Section } from '../components/ui'
import { api } from '../lib/api'
import { itemText } from '../lib/format'
import { haptic, inTelegram } from '../lib/tg'
import type { Folder, Me, Person, PersonDetail, SameCard } from '../types'

export default function Home() {
  const navigate = useNavigate()
  const [me, setMe] = useState<Me | null>(null)
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [cards, setCards] = useState<SameCard[]>([])
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Person[] | null>(null)
  const [selected, setSelected] = useState<PersonDetail | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showMerge, setShowMerge] = useState(false)

  const load = useCallback(() => {
    setError(null)
    Promise.all([api.me(), api.folders.list(), api.sameCards.list()])
      .then(([m, f, c]) => {
        setMe(m)
        setFolders(f)
        setCards(c)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  // Instant search (debounced)
  useEffect(() => {
    if (!q.trim()) return setResults(null)
    const t = setTimeout(() => api.people.search(q).then(setResults).catch(() => setResults([])), 150)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    if (!selecting || !inTelegram()) return
    const exit = () => exitSelect()
    WebApp.BackButton.show()
    WebApp.BackButton.onClick(exit)
    return () => {
      WebApp.BackButton.offClick(exit)
      WebApp.BackButton.hide()
    }
  }, [selecting])

  function exitSelect() {
    setSelecting(false)
    setSelectedIds([])
  }
  function toggleSelect(id: string) {
    haptic.select()
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  function handleMerged(merged: Folder) {
    setFolders((prev) => [merged, ...(prev ?? []).filter((f) => !selectedIds.includes(f.id))].sort((a, b) => b.date_end.localeCompare(a.date_end)))
    setShowMerge(false)
    exitSelect()
    haptic.ok()
  }
  async function openPerson(id: string) {
    haptic.tap()
    setSelected(await api.people.get(id))
  }

  const toLock = cards.filter((c) => c.status === 'proposed' && !c.locked_by_you)
  const people = (folders ?? []).reduce((n, f) => n + f.people.length, 0)

  return (
    <Page
      title="Recall"
      subtitle={selecting ? `${selectedIds.length} selected · tap folders to merge` : folders ? `${people} ${people === 1 ? 'person' : 'people'} · ${folders.length} ${folders.length === 1 ? 'day' : 'days'}` : ' '}
      right={
        selecting ? (
          <button
            onClick={() => setShowMerge(true)}
            disabled={selectedIds.length < 2}
            style={{ padding: '8px 16px', background: selectedIds.length >= 2 ? C.accent : C.card, color: selectedIds.length >= 2 ? '#fff' : C.dim, border: 'none', borderRadius: 20, fontSize: 14, fontWeight: 600 }}
          >
            Merge{selectedIds.length >= 2 ? ` (${selectedIds.length})` : ''}
          </button>
        ) : (
          <button aria-label="My QR and settings" onClick={() => navigate('/me')} style={{ width: 36, height: 36, borderRadius: '50%', background: C.card, border: 'none', color: C.sub, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            {me?.name?.[0] ?? '·'}
          </button>
        )
      }
    >
      <Section>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search people, companies, notes"
          style={{ width: '100%', padding: '11px 14px', background: C.card, color: C.text, border: `1px solid ${C.line}`, borderRadius: 12, fontSize: 15, outline: 'none' }}
        />
      </Section>

      {error && <ErrorBox error={error} onRetry={load} />}

      {results ? (
        <Section title={`${results.length} result${results.length === 1 ? '' : 's'}`}>
          {results.length === 0 ? (
            <Empty icon="🔎" title="Nobody matches" text="Try a name, company, or something you noted." />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {results.map((p) => (
                <PlayerCard key={p.id} person={p} onClick={() => openPerson(p.id)} />
              ))}
            </div>
          )}
        </Section>
      ) : (
        <>
          {!selecting && (
            <Section>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <Card onClick={() => navigate('/remembers-me')}>
                  <div style={{ fontSize: 20 }}>👀</div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6 }}>Who remembers me</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>What others keep about you</div>
                </Card>
                <Card onClick={() => navigate('/me')}>
                  <div style={{ fontSize: 20 }}>▦</div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6 }}>My QR</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>Connect + live mic status</div>
                </Card>
              </div>
            </Section>
          )}

          {!selecting && toLock.length > 0 && (
            <Section title="Waiting for your lock">
              {toLock.map((c) => (
                <Card key={c.id} onClick={() => navigate(`/same-card/${c.id}`)} style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>🤝 Next steps with {c.other_name}</div>
                  <div style={{ fontSize: 13, color: C.sub, marginTop: 4 }}>{[...c.you_owe.map((i) => `You: ${itemText(i)}`), ...c.they_owe.map((i) => `${c.other_name.split(' ')[0]}: ${itemText(i)}`)].slice(0, 2).join(' · ')}</div>
                </Card>
              ))}
            </Section>
          )}

          <Section title={selecting ? undefined : 'By day'}>
            {!folders && !error ? (
              <Loading rows={2} />
            ) : folders && folders.length === 0 ? (
              <Empty icon="📁" title="No one yet" text="People land here by day: from your meetings, notes on the G2, and anyone who scans your QR." />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                {(folders ?? []).map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    selected={selectedIds.includes(folder.id)}
                    onClick={() => (selecting ? toggleSelect(folder.id) : navigate(`/folder/${folder.id}`, { state: { folder } }))}
                    onLongPress={() => {
                      if (selecting) return
                      haptic.press()
                      setSelecting(true)
                      setSelectedIds([folder.id])
                    }}
                  />
                ))}
              </div>
            )}
            {!selecting && (folders?.length ?? 0) > 1 && <div style={{ fontSize: 12, color: C.dim, margin: '10px 4px 0' }}>Long-press a day to merge days into one event.</div>}
          </Section>
        </>
      )}

      {showMerge && folders && <MergeFlow selectedIds={selectedIds} folders={folders} onMerge={handleMerged} onCancel={() => setShowMerge(false)} />}
      <CardDetail person={selected} open={Boolean(selected)} onClose={() => setSelected(null)} onChange={setSelected} />
    </Page>
  )
}
