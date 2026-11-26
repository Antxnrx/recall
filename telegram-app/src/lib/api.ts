import type { Folder, Person, PersonDetail } from '../types'
import { mockFolders, mockPeople } from './mock'

// Empty string = same origin (production, served from backend)
// Set VITE_API_URL=http://localhost:3001 for local dev with separate servers
const API_URL = import.meta.env.VITE_API_URL ?? ''
const USE_MOCK = false

function getInitData(): string {
  try {
    const initData = window.Telegram?.WebApp?.initData || ''
    if (!initData && import.meta.env.DEV) return 'dev'
    return initData
  } catch {
    return import.meta.env.DEV ? 'dev' : ''
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-init-data': getInitData(),
      ...options?.headers,
    },
  })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

export const api = {
  folders: {
    list: (): Promise<Folder[]> =>
      USE_MOCK ? Promise.resolve(mockFolders) : request('/api/folders'),

    rename: (id: string, name: string): Promise<Folder> =>
      USE_MOCK
        ? Promise.resolve({ ...mockFolders.find(f => f.id === id)!, name })
        : request(`/api/folders/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),

    merge: (ids: string[], name: string): Promise<Folder> =>
      USE_MOCK
        ? Promise.resolve({ ...mockFolders[0], id: 'merged', name, people: mockPeople })
        : request('/api/folders/merge', { method: 'POST', body: JSON.stringify({ folder_ids: ids, name }) }),
  },

  people: {
    list: (): Promise<Person[]> =>
      USE_MOCK ? Promise.resolve(mockPeople) : request('/api/people'),

    get: (id: string): Promise<PersonDetail> =>
      USE_MOCK
        ? Promise.resolve(mockPeople.find(p => p.id === id) as PersonDetail)
        : request(`/api/people/${id}`),
  },

  telegram: {
    sync: (): Promise<{ synced: number }> =>
      USE_MOCK ? Promise.resolve({ synced: 4 }) : request('/api/telegram/sync', { method: 'POST' }),
  },

  zones: {
    list: (): Promise<Array<{ zone_index: number; people: Person }>> =>
      USE_MOCK ? Promise.resolve([]) : request('/api/zones'),

    assign: (zone_index: number, person_id: string): Promise<void> =>
      USE_MOCK ? Promise.resolve() : request('/api/zones', { method: 'POST', body: JSON.stringify({ zone_index, person_id }) }),
  },
}
