import type { Folder, Me, Person, PersonDetail, Receipt, RemembersMe, RoleBadge, SameCard } from '../types'

// Same origin by default (the backend serves the Mini App at /app/).
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

/**
 * Telegram's signed initData proves who is using the app. Outside Telegram
 * (a plain browser against a DEMO_MODE backend) "?demo=2" picks a demo user;
 * the default is Megh (1).
 */
export function authHeader(initData: string | undefined, search: string): string {
  if (initData) return initData
  const demo = new URLSearchParams(search).get('demo') ?? sessionStorage.getItem('recall.demo') ?? '1'
  sessionStorage.setItem('recall.demo', demo)
  return `demo:${/^\d+$/.test(demo) ? demo : '1'}`
}

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      'x-telegram-init-data': authHeader(window.Telegram?.WebApp?.initData, window.location.search),
    },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Request failed (${res.status})`, res.status)
  return data as T
}

export const api = {
  me: () => request<Me>('/api/app/me'),
  folders: {
    list: () => request<Folder[]>('/api/app/folders'),
    rename: (id: string, name: string) => request<{ id: string; name: string }>(`/api/app/folders/${id}`, { method: 'PATCH', body: { name } }),
    merge: (ids: string[], name: string) => request<Folder>('/api/app/folders/merge', { method: 'POST', body: { folder_ids: ids, name } }),
  },
  people: {
    search: (q: string) => request<Person[]>(`/api/app/people?q=${encodeURIComponent(q)}`),
    get: (id: string) => request<PersonDetail>(`/api/app/people/${id}`),
    setRole: (id: string, role: RoleBadge) => request<PersonDetail>(`/api/app/people/${id}`, { method: 'PATCH', body: { role_badge: role } }),
    proposeSameCard: (id: string) => request<SameCard>(`/api/app/people/${id}/same-card`, { method: 'POST' }),
  },
  commitments: {
    setStatus: (id: string, status: 'open' | 'done' | 'dropped') => request<{ id: string; status: string }>(`/api/app/commitments/${id}`, { method: 'PATCH', body: { status } }),
  },
  sameCards: {
    list: () => request<SameCard[]>('/api/app/same-cards'),
    get: (id: string) => request<SameCard>(`/api/app/same-cards/${id}`),
    lock: (id: string) => request<SameCard>(`/api/app/same-cards/${id}/lock`, { method: 'POST' }),
  },
  receipts: {
    get: (id: string) => request<Receipt>(`/api/app/receipts/${id}`),
    approve: (id: string) => request<Receipt>(`/api/app/receipts/${id}/approve`, { method: 'POST' }),
    edit: (id: string, content: string) => request<Receipt>(`/api/app/receipts/${id}/edit`, { method: 'POST', body: { content } }),
    remove: (id: string) => request<Receipt>(`/api/app/receipts/${id}/delete`, { method: 'POST' }),
  },
  remembersMe: {
    list: () => request<RemembersMe[]>('/api/app/remembers-me'),
    forget: (personId: string) => request<{ removed: number }>(`/api/app/remembers-me/${personId}/forget`, { method: 'POST' }),
  },
}
