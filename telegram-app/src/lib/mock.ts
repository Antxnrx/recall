import type { Folder, PersonDetail } from '../types'

export const mockPeople: PersonDetail[] = [
  {
    id: '1', user_id: 'u1', name: 'Megh Vyas', telegram_username: 'MeghVyas3132',
    role_badge: 'Builder', topics: ['supabase', 'design', 'hackathons'], level: 7,
    message_count: 128, mutual_groups: ['ETHIndia Builders', 'Recall Dev'],
    created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    latest_memory: 'building Recall together, shipping before midnight',
    memories: [
      { id: 'm1', person_id: '1', content: 'building Recall together, shipping before midnight', source: 'voice', captured_at: '2026-12-01T10:00:00Z' },
      { id: 'm2', person_id: '1', content: 'wants to add Omi integration after the hackathon', source: 'voice', captured_at: '2026-11-30T22:00:00Z' },
    ],
  },
  {
    id: '2', user_id: 'u1', name: 'Ryan Park', telegram_username: 'ryanpark_l0',
    role_badge: 'Protocol', topics: ['LayerZero', 'zkVM', 'audits'], level: 4,
    message_count: 23, mutual_groups: ['ETHIndia Builders'],
    created_at: '2026-12-01T14:00:00Z', updated_at: '2026-12-01T14:00:00Z',
    latest_memory: 'v3 audit window opens in March, looking for teams',
    memories: [
      { id: 'm3', person_id: '2', content: 'v3 audit window opens in March, looking for teams', source: 'voice', captured_at: '2026-12-01T14:00:00Z' },
    ],
  },
  {
    id: '3', user_id: 'u1', name: 'Priya Sharma', telegram_username: 'priyavc',
    role_badge: 'Investor', topics: ['web3 VC', 'DeFi', 'privacy'], level: 5,
    message_count: 61, mutual_groups: ['TVM Ventures Community'],
    created_at: '2026-12-02T09:00:00Z', updated_at: '2026-12-02T09:00:00Z',
    latest_memory: 'very interested in privacy-preserving social tools',
    memories: [
      { id: 'm4', person_id: '3', content: 'very interested in privacy-preserving social tools', source: 'voice', captured_at: '2026-12-02T09:00:00Z' },
    ],
  },
  {
    id: '4', user_id: 'u1', name: 'Dev Anand', telegram_username: 'dev_perps',
    role_badge: 'Trader', topics: ['Hyperliquid', 'perps', 'arbitrage'], level: 3,
    message_count: 14, mutual_groups: ['ETHIndia Builders'],
    created_at: '2026-12-02T16:00:00Z', updated_at: '2026-12-02T16:00:00Z',
    latest_memory: 'going full-time on trading, leaving his job next month',
    memories: [
      { id: 'm5', person_id: '4', content: 'going full-time on trading, leaving his job next month', source: 'voice', captured_at: '2026-12-02T16:00:00Z' },
    ],
  },
]

export const mockFolders: Folder[] = [
  {
    id: 'f1', user_id: 'u1', name: 'ETHIndia 2026',
    date_start: '2026-12-01', date_end: '2026-12-02',
    people: mockPeople,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-02T23:59:00Z',
  },
  {
    id: 'f2', user_id: 'u1', name: '25/11/2026',
    date_start: '2026-11-25', date_end: '2026-11-25',
    people: [mockPeople[0], mockPeople[2]],
    created_at: '2026-11-25T00:00:00Z', updated_at: '2026-11-25T23:59:00Z',
  },
]
