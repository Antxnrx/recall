import { createHash } from 'node:crypto'
import type { LedgerEntry, Store } from '../store/types.js'

const GENESIS = '0'.repeat(64)

/** Canonical JSON with sorted keys, so the hash doesn't depend on key order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function hashEntry(e: Omit<LedgerEntry, 'hash'>): string {
  return createHash('sha256')
    .update(canonical({ userId: e.userId, seq: e.seq, ts: e.ts, type: e.type, data: e.data, prevHash: e.prevHash }))
    .digest('hex')
}

/**
 * Append-only, hash-chained consent ledger. Records capture state, consent and
 * deletions — never note content — so anyone can check what happened and when.
 */
export class Ledger {
  private queue = new Map<string, Promise<unknown>>()
  constructor(private store: Store) {}

  append(userId: string, type: string, data: Record<string, unknown> = {}): Promise<LedgerEntry> {
    // Serialize per user so seq/prevHash stay consistent under concurrency.
    const prev = this.queue.get(userId) ?? Promise.resolve()
    const next = prev.then(async () => {
      const last = await this.store.lastLedger(userId)
      const base = { userId, seq: (last?.seq ?? 0) + 1, ts: new Date().toISOString(), type, data, prevHash: last?.hash ?? GENESIS }
      const entry: LedgerEntry = { ...base, hash: hashEntry(base) }
      await this.store.appendLedger(entry)
      return entry
    })
    this.queue.set(userId, next.catch(() => undefined))
    return next
  }

  async list(userId: string) {
    return this.store.listLedger(userId)
  }
}

export function verifyChain(entries: LedgerEntry[]): { ok: boolean; brokenAt?: number } {
  let prevHash = GENESIS
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]
    if (e.seq !== i + 1 || e.prevHash !== prevHash || hashEntry(e) !== e.hash) return { ok: false, brokenAt: e.seq }
    prevHash = e.hash
  }
  return { ok: true }
}
