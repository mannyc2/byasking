/**
 * Token format: `<kind>_<30 random base62><6 base62 CRC32>`.
 * The checksum lets the edge refuse a mistyped or made-up token before any database read,
 * and lets secret scanners recognise a real one. Only the SHA-256 hash is stored, with the
 * display prefix and last four characters so the settings page can tell tokens apart.
 */
export const TOKEN_KINDS = ["stp", "sta", "str"] as const
export type TokenKind = (typeof TOKEN_KINDS)[number]

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const BODY = 30
const CHECK = 6
const SHAPE = /^(stp|sta|str)_([0-9A-Za-z]{36})$/

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

export const crc32 = (text: string): number => {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(text)) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const base62 = (value: number, width: number): string => {
  let out = ""
  let n = value
  for (let i = 0; i < width; i++) {
    out = ALPHABET[n % 62] + out
    n = Math.floor(n / 62)
  }
  return out
}

/** Uniform base62 characters by rejection sampling, so no character is more likely than another. */
export const randomBase62 = (length: number): string => {
  let out = ""
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2))
    for (const b of bytes) {
      if (b < 248 && out.length < length) out += ALPHABET[b % 62]
    }
  }
  return out
}

const checksum = (kind: TokenKind, body: string) => base62(crc32(`${kind}_${body}`), CHECK)

export interface MintedToken {
  readonly token: string
  readonly hash: string
  readonly prefix: string
  readonly lastFour: string
}

export const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

export const mintToken = async (kind: TokenKind): Promise<MintedToken> => {
  const body = randomBase62(BODY)
  const token = `${kind}_${body}${checksum(kind, body)}`
  return { token, hash: await sha256Hex(token), prefix: token.slice(0, 8), lastFour: token.slice(-4) }
}

/** The token's kind when its shape and checksum are right; null otherwise. No I/O. */
export const tokenKind = (token: string): TokenKind | null => {
  const match = SHAPE.exec(token)
  if (!match) return null
  const kind = match[1] as TokenKind
  const rest = match[2]!
  return checksum(kind, rest.slice(0, BODY)) === rest.slice(BODY) ? kind : null
}
