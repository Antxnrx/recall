const enc = new TextEncoder()

export const utf8Len = (s: string) => enc.encode(s).length

function trimToBytes(s: string, max: number): string {
  if (utf8Len(s) <= max) return s
  const budget = max - utf8Len('…')
  let out = ''
  for (const ch of s) {
    if (utf8Len(out + ch) > budget) break
    out += ch
  }
  return out.trimEnd() + '…'
}

/** One line: collapse whitespace (including newlines) and trim to a UTF-8 byte budget. */
export function fitBytes(s: string, max: number): string {
  return trimToBytes(s.replace(/\s+/g, ' ').trim(), max)
}

/** A list-item-sized line (G2 list items are capped at 63 bytes). */
export const line = (s: string) => fitBytes(s, 63)

/** Several lines, newlines kept, whole block inside the text budget. */
export function block(lines: string[], maxBytes = 900): string {
  const joined = lines.map((l) => l.replace(/[^\S\n]+/g, ' ').trim()).join('\n')
  return trimToBytes(joined, maxBytes)
}
