import type { Store, User } from '../store/types.js'
import type { RecallBus } from './events.js'
import type { Ledger } from './ledger.js'

export type CaptureState = 'off' | 'listening' | 'processing'

export interface GlassState {
  state: CaptureState
  since: string
  captureId?: string
}

export interface PublicGlassView {
  wearer: string
  state: CaptureState
  since: string
  /** What the mic captures when on: only the wearer's own voice, while they hold the touchpad. */
  mode: 'wearer-only, hold-to-talk'
  declined?: { byName: string; at: string }
}

interface Decline {
  byName: string
  at: string
  captureId?: string
  delivered: boolean
}

const DECLINE_WINDOW_MS = 2 * 60_000
/** How long a declined capture stays blocked by id (its note could be confirmed later than the window). */
const DECLINED_CAPTURE_TTL_MS = 24 * 60 * 60_000

/**
 * Glass Status: lets the person across the table see what the wearer's glasses
 * are doing right now, and ask for nothing to be noted. Live state is in memory
 * (it's real-time); every transition and every decline goes to the ledger.
 */
export class Glass {
  private states = new Map<string, GlassState>()
  private declines = new Map<string, Decline[]>()
  private subs = new Map<string, Set<(v: PublicGlassView) => void>>()

  constructor(private store: Store, private ledger: Ledger, private bus: RecallBus, private now: () => Date = () => new Date()) {}

  get(userId: string): GlassState {
    return this.states.get(userId) ?? { state: 'off', since: new Date(0).toISOString() }
  }

  async setState(user: User, state: CaptureState, captureId?: string) {
    const prev = this.get(user.id)
    if (prev.state === state && prev.captureId === captureId) return prev
    const next: GlassState = { state, since: this.now().toISOString(), captureId: state === 'off' ? prev.captureId : captureId }
    this.states.set(user.id, next)
    if (state !== 'processing') await this.ledger.append(user.id, state === 'listening' ? 'capture.started' : 'capture.stopped', { captureId: captureId ?? prev.captureId, mode: 'wearer-only' })
    this.notify(user)
    return next
  }

  /** Public view for the status page (by the opaque token in the wearer's QR). */
  async view(statusToken: string): Promise<PublicGlassView | null> {
    const user = await this.store.getUserByStatusToken(statusToken)
    if (!user) return null
    return this.publicView(user)
  }

  private publicView(user: User): PublicGlassView {
    const s = this.get(user.id)
    const last = this.recentDeclines(user.id).at(-1)
    return { wearer: user.displayName.split(/\s+/)[0], state: s.state, since: s.since, mode: 'wearer-only, hold-to-talk', declined: last ? { byName: last.byName, at: last.at } : undefined }
  }

  /** "Please don't note me". Applies to the current capture and to anything captured in the next 2 minutes. */
  async decline(statusToken: string, byName: string): Promise<PublicGlassView | null> {
    const user = await this.store.getUserByStatusToken(statusToken)
    if (!user) return null
    const name = byName.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40) || 'Someone nearby'
    const s = this.get(user.id)
    const d: Decline = { byName: name, at: this.now().toISOString(), captureId: s.state !== 'off' ? s.captureId : undefined, delivered: false }
    this.declines.set(user.id, [...this.allDeclines(user.id), d])
    await this.ledger.append(user.id, 'capture.declined', { captureId: d.captureId, byName: name })
    this.bus.emit('glass.declined', { userId: user.id, byName: name, captureId: d.captureId })
    this.notify(user)
    return this.publicView(user)
  }

  /**
   * True if this capture must not be turned into a note: it is the capture someone declined (at any
   * later time), or any capture while a decline is less than 2 minutes old.
   */
  isDeclined(userId: string, captureId?: string): boolean {
    if (this.recentDeclines(userId).length > 0) return true
    return Boolean(captureId) && this.allDeclines(userId).some((d) => d.captureId === captureId)
  }

  /** Name of whoever declined most recently (inside the window or for this capture), for the lens. */
  declinedBy(userId: string, captureId?: string): string {
    const own = captureId ? this.allDeclines(userId).filter((d) => d.captureId === captureId).at(-1) : undefined
    return (own ?? this.recentDeclines(userId).at(-1))?.byName ?? 'Someone nearby'
  }

  /** Declines the lens hasn't shown yet. */
  takePending(userId: string): { byName: string; at: string }[] {
    const pending = this.recentDeclines(userId).filter((d) => !d.delivered)
    pending.forEach((d) => (d.delivered = true))
    return pending.map(({ byName, at }) => ({ byName, at }))
  }

  subscribe(user: User, fn: (v: PublicGlassView) => void): () => void {
    const set = this.subs.get(user.id) ?? new Set()
    set.add(fn)
    this.subs.set(user.id, set)
    return () => set.delete(fn)
  }

  /** Declines still inside the 2-minute window. */
  private recentDeclines(userId: string): Decline[] {
    const cutoff = this.now().getTime() - DECLINE_WINDOW_MS
    return this.allDeclines(userId).filter((d) => new Date(d.at).getTime() >= cutoff)
  }

  /** Every decline from the last 24 hours (older ones are dropped). */
  private allDeclines(userId: string): Decline[] {
    const cutoff = this.now().getTime() - DECLINED_CAPTURE_TTL_MS
    const list = (this.declines.get(userId) ?? []).filter((d) => new Date(d.at).getTime() >= cutoff)
    this.declines.set(userId, list)
    return list
  }

  private notify(user: User) {
    const v = this.publicView(user)
    for (const fn of this.subs.get(user.id) ?? []) fn(v)
  }
}
