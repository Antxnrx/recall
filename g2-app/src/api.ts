import type { Decline, LateOption, Meeting, VoiceResult, LensSameCard } from './core/types'

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message)
  }
}

export class RecallApi {
  constructor(private base: string, private getToken: () => string | undefined, private demoTranscripts: string[] = []) {}

  private async req<T>(path: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<T> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const token = this.getToken()
      const res = await fetch(`${this.base}${path}`, {
        ...init,
        signal: ctrl.signal,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `HTTP ${res.status}`, res.status, body)
      return body as T
    } catch (err) {
      if (err instanceof ApiError) throw err
      throw new ApiError(ctrl.signal.aborted ? 'Server timed out' : 'Offline · check connection', 0)
    } finally {
      clearTimeout(timer)
    }
  }

  pairStart() {
    return this.req<{ code: string; deviceToken: string }>('/api/pair/start', { method: 'POST' })
  }
  pairStatus() {
    return this.req<{ paired: boolean; name?: string; googleConnected: boolean }>('/api/pair/status')
  }
  next() {
    return this.req<{ meeting: Meeting | null; declines: Decline[] }>('/api/next')
  }
  lateOptions(eventId: string) {
    return this.req<{ options: LateOption[] }>(`/api/late/options?eventId=${encodeURIComponent(eventId)}`)
  }
  stage(eventId: string, optionId: string) {
    return this.req<{ actionId: string; confirmText: string }>('/api/late', { method: 'POST', body: JSON.stringify({ eventId, optionId }) })
  }
  confirm(actionId: string) {
    return this.req<{ actionId: string; resultText: string; undoSeconds: number }>(`/api/actions/${encodeURIComponent(actionId)}/confirm`, { method: 'POST' })
  }
  undo(actionId: string) {
    return this.req<{ resultText: string }>(`/api/actions/${encodeURIComponent(actionId)}/undo`, { method: 'POST' })
  }
  openSameCard(personId: string, eventId?: string) {
    return this.req<{ lens: LensSameCard }>('/api/same-card', { method: 'POST', body: JSON.stringify({ personId, eventId }) })
  }
  lockSameCard(cardId: string) {
    return this.req<{ lens: LensSameCard }>(`/api/same-card/${encodeURIComponent(cardId)}/lock`, { method: 'POST' })
  }
  capture(state: 'listening' | 'off', captureId: string) {
    return this.req<{ declined: boolean; pending: Decline[] }>('/api/capture', { method: 'POST', body: JSON.stringify({ state, captureId }) })
  }
  async voice(pcm: Uint8Array, q: { mode: 'note' | 'command'; captureId: string; eventId?: string; personId?: string }): Promise<VoiceResult> {
    const params = new URLSearchParams({ mode: q.mode, captureId: q.captureId, ...(q.eventId ? { eventId: q.eventId } : {}), ...(q.personId ? { personId: q.personId } : {}) })
    const demo = this.demoTranscripts.shift()
    try {
      // Copy into a fresh ArrayBuffer: fetch's BodyInit doesn't accept views over shared/offset buffers.
      const body = pcm.slice().buffer as ArrayBuffer
      return await this.req<VoiceResult>(`/api/voice?${params}`, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream', ...(demo ? { 'X-Demo-Transcript': demo } : {}) } }, 30_000)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && (err.body as { kind?: string })?.kind === 'declined') return err.body as VoiceResult
      throw err
    }
  }
  saveNote(noteId: string) {
    return this.req<{ resultText: string }>(`/api/notes/${encodeURIComponent(noteId)}/confirm`, { method: 'POST' })
  }
  discardNote(noteId: string) {
    return this.req<{ resultText: string }>(`/api/notes/${encodeURIComponent(noteId)}/discard`, { method: 'POST' })
  }
}
