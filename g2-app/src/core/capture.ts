// Wearer-only capture. The Even app tags each processed audio frame from the
// glasses with a speaker role (self / other / unknown). Policy:
//   • "other" frames are always dropped, on the phone, before anything is sent.
//   • If the host classifies any frame in this capture, only "self" frames are
//     kept (fail closed: "unknown" frames are dropped too).
//   • If the host never classifies (simulator, older Even app), hold-to-talk is
//     the boundary and unknown frames are kept.

export type Role = 'self' | 'other' | 'unknown'

export interface Frame {
  pcm: Uint8Array
  role: Role
}

export interface CaptureStats {
  kept: number
  droppedOther: number
  droppedUnknown: number
  classified: boolean
}

export const MAX_CAPTURE_BYTES = 16000 * 2 * 15 // 15 s

export class Capture {
  private frames: Frame[] = []
  private bytes = 0

  push(pcm: Uint8Array, role: string | undefined) {
    if (this.bytes >= MAX_CAPTURE_BYTES) return
    const r: Role = role === 'self' || role === 'other' ? role : 'unknown'
    // Copy: the bridge may reuse the buffer.
    this.frames.push({ pcm: new Uint8Array(pcm), role: r })
    this.bytes += pcm.byteLength
  }

  finish(): { pcm: Uint8Array; stats: CaptureStats } {
    const classified = this.frames.some((f) => f.role !== 'unknown')
    const keep = (f: Frame) => f.role === 'self' || (f.role === 'unknown' && !classified)
    const kept = this.frames.filter(keep)
    const out = new Uint8Array(kept.reduce((n, f) => n + f.pcm.byteLength, 0))
    let o = 0
    for (const f of kept) {
      out.set(f.pcm, o)
      o += f.pcm.byteLength
    }
    const stats = {
      kept: kept.length,
      droppedOther: this.frames.filter((f) => f.role === 'other').length,
      droppedUnknown: this.frames.filter((f) => f.role === 'unknown').length - kept.filter((f) => f.role === 'unknown').length,
      classified,
    }
    this.frames = []
    this.bytes = 0
    return { pcm: out, stats }
  }

  discard() {
    this.frames = []
    this.bytes = 0
  }
}
