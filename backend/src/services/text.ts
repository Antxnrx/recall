/** G2 list items are capped at 63 UTF-8 bytes; text pages at ~1,000 on create. */
export const LIST_ITEM_MAX_BYTES = 63

export function utf8Len(s: string): number {
  return Buffer.byteLength(s, 'utf8')
}

/** Trim to a UTF-8 byte budget without splitting a character, adding "…" when cut. */
export function fitBytes(s: string, max = LIST_ITEM_MAX_BYTES): string {
  const clean = s.replace(/\s+/g, ' ').trim()
  if (utf8Len(clean) <= max) return clean
  const ellipsis = '…'
  const budget = max - utf8Len(ellipsis)
  let out = ''
  for (const ch of clean) {
    if (utf8Len(out + ch) > budget) break
    out += ch
  }
  return out.trimEnd() + ellipsis
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}
