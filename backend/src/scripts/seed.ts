// Run: NODE_ENV=development node --env-file=.env node_modules/.bin/tsx src/scripts/seed.ts
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
)

const DEMO_PEOPLE = [
  {
    name: 'Ryan Park',
    telegram_username: 'ryanpark_l0',
    role_badge: 'Protocol',
    topics: ['LayerZero', 'omnichain', 'bridges'],
    level: 4,
    message_count: 112,
    snippet: 'Building the messaging layer for all chains. LayerZero v3 ships next month.',
  },
  {
    name: 'Priya Sharma',
    telegram_username: 'priyavc',
    role_badge: 'Investor',
    topics: ['DeFi', 'web3 infra', 'early stage'],
    level: 5,
    message_count: 87,
    snippet: "Led Aave's Series B. Currently deploying $50M into zero-knowledge infra.",
  },
  {
    name: 'Dev Anand',
    telegram_username: 'dev_perps',
    role_badge: 'Trader',
    topics: ['perps', 'market making', 'on-chain options'],
    level: 3,
    message_count: 234,
    snippet: 'Running delta-neutral strategies across dYdX and Hyperliquid.',
  },
  {
    name: 'Megh Vyas',
    telegram_username: 'MeghVyas3132',
    role_badge: 'Builder',
    topics: ['G2 apps', 'wearables', 'AI pipelines'],
    level: 7,
    message_count: 341,
    snippet: 'Co-building Recall — spatial social memory for G2. ETHGlobal finalist.',
  },
]

const DEMO_ZONES = [
  { zone_index: 0, person_name: 'Ryan Park' },
  { zone_index: 2, person_name: 'Priya Sharma' },
  { zone_index: 4, person_name: 'Dev Anand' },
]

async function seed() {
  console.log('Seeding Recall demo data...\n')

  // ── Get or create dev recall_user (telegram_id = 0) ───────────────────
  const { data: devUser, error: userErr } = await supabase
    .from('recall_users')
    .upsert(
      { telegram_id: 0, username: 'dev', first_name: 'Dev' },
      { onConflict: 'telegram_id' }
    )
    .select('id')
    .single()

  if (userErr || !devUser) {
    console.error('Failed to upsert dev user:', userErr?.message)
    process.exit(1)
  }

  const userId = devUser.id
  console.log(`Dev user: ${userId}`)

  // ── Clear existing demo data ───────────────────────────────────────────
  await supabase.from('zone_assignments').delete().eq('user_id', userId)
  const { data: existingPeople } = await supabase.from('people').select('id').eq('user_id', userId)
  if (existingPeople?.length) {
    const ids = existingPeople.map(p => p.id)
    await supabase.from('folder_people').delete().in('person_id', ids)
    await supabase.from('memories').delete().in('person_id', ids)
    await supabase.from('people').delete().eq('user_id', userId)
  }
  await supabase.from('folders').delete().eq('user_id', userId)
  console.log('Cleared existing data.')

  // ── Insert people ──────────────────────────────────────────────────────
  const { data: insertedPeople, error: peopleErr } = await supabase
    .from('people')
    .insert(
      DEMO_PEOPLE.map(p => ({
        user_id: userId,
        name: p.name,
        telegram_username: p.telegram_username,
        role_badge: p.role_badge,
        topics: p.topics,
        level: p.level,
        message_count: p.message_count,
        mutual_groups: [],
      }))
    )
    .select()

  if (peopleErr || !insertedPeople) {
    console.error('Failed to insert people:', peopleErr?.message)
    process.exit(1)
  }

  console.log(`Inserted ${insertedPeople.length} people.`)

  const byName = Object.fromEntries(insertedPeople.map(p => [p.name, p]))

  // ── Insert memories ────────────────────────────────────────────────────
  const memories = DEMO_PEOPLE.map(p => ({
    person_id: byName[p.name].id,
    content: p.snippet,
    source: 'telegram' as const,
    captured_at: new Date(Date.now() - Math.random() * 86400000 * 2).toISOString(),
  }))

  await supabase.from('memories').insert(memories)
  console.log(`Inserted ${memories.length} memories.`)

  // ── Create folders ─────────────────────────────────────────────────────
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)

  const { data: folders } = await supabase
    .from('folders')
    .insert([
      {
        user_id: userId,
        name: 'ETHIndia 2026 — Day 1',
        date_start: yesterday,
        date_end: yesterday,
      },
      {
        user_id: userId,
        name: today === new Date().toISOString().slice(0, 10)
          ? new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
          : today,
        date_start: today,
        date_end: today,
      },
    ])
    .select()

  if (!folders) { console.error('Folder insert failed'); process.exit(1) }
  console.log(`Inserted ${folders.length} folders.`)

  const [folder1, folder2] = folders

  // ── Link people to folders ─────────────────────────────────────────────
  const fp1 = ['Ryan Park', 'Priya Sharma'].map(n => ({
    folder_id: folder1.id, person_id: byName[n].id,
  }))
  const fp2 = ['Dev Anand', 'Megh Vyas', 'Ryan Park'].map(n => ({
    folder_id: folder2.id, person_id: byName[n].id,
  }))

  await supabase.from('folder_people').insert([...fp1, ...fp2])
  console.log('Linked people to folders.')

  // ── Set zone assignments ───────────────────────────────────────────────
  const zoneRows = DEMO_ZONES.map(z => ({
    user_id: userId,
    zone_index: z.zone_index,
    person_id: byName[z.person_name].id,
  }))
  await supabase.from('zone_assignments').insert(zoneRows)
  console.log(`Assigned ${zoneRows.length} zones.`)

  console.log('\n✓ Seed complete.')
  console.log('  Zones: Ryan=0 (Ahead), Priya=2 (Right), Dev=4 (Left)')
  console.log('  Folders: ETHIndia 2026 Day 1 · Today')
  console.log('  People: Ryan Park (Protocol) · Priya Sharma (Investor) · Dev Anand (Trader) · Megh Vyas (Builder)')
}

seed().catch(e => { console.error(e); process.exit(1) })
