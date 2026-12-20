/**
 * A text as a vector without a model: its words, their pairs and the three-letter pieces of each word, each counted into
 * one of a fixed number of places by a hash. Texts that share words or parts of words share places, so cosine
 * similarity rises with how much they have in common, and "enquire" lands near "enquiry" through the pieces they share.
 * The same text always gives the same vector, so tests and offline work need no network and no keys.
 */
import type { Vector } from "./port.ts"

export const LOCAL_MODEL = "local/feature-hash-v1"
export const LOCAL_DIMENSIONS = 384

/** Words too common to say what a text is about. They still count, a little. */
const COMMON = new Set(
  "a an and are as at be but by can do for from had has have he her his how i if in is it its me my no not of on or our she so that the their them then there they this to was we were what when which who why will with you your".split(
    " "
  )
)

const WEIGHT = { word: 1, common: 0.2, pair: 0.6, piece: 0.35 } as const

/** FNV-1a, 32 bits. */
const fnv1a = (text: string, seed: number): number => {
  let hash = 0x811c9dc5 ^ seed
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** The words of a text, lowercased and without accents, so `Socrates` and `sócrates` are one word. */
export const wordsOf = (text: string): ReadonlyArray<string> =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

const piecesOf = (word: string): ReadonlyArray<string> => {
  const padded = `^${word}$`
  return Array.from({ length: Math.max(0, padded.length - 2) }, (_, i) => padded.slice(i, i + 3))
}

/** Each feature of the text: what one occurrence weighs, and how many times it occurs. */
const featuresOf = (text: string): ReadonlyMap<string, { readonly weight: number; readonly n: number }> => {
  const found = new Map<string, { readonly weight: number; readonly n: number }>()
  const add = (feature: string, weight: number) => found.set(feature, { weight, n: (found.get(feature)?.n ?? 0) + 1 })
  const words = wordsOf(text)
  words.forEach((word, i) => {
    const common = COMMON.has(word)
    add(`w:${word}`, common ? WEIGHT.common : WEIGHT.word)
    const next = words[i + 1]
    if (next !== undefined && !(common && COMMON.has(next))) add(`p:${word} ${next}`, WEIGHT.pair)
    if (!common) for (const piece of piecesOf(word)) add(`t:${piece}`, WEIGHT.piece)
  })
  return found
}

/**
 * The vector for a text, of length `dimensions`, scaled to length 1. A feature counted often adds less each time
 * (`1 + log n`), so a word repeated doesn't drown the rest. A sign from a second hash keeps collisions from adding up.
 */
export const featureHash = (text: string, dimensions: number = LOCAL_DIMENSIONS): Vector => {
  const values = new Float64Array(dimensions)
  for (const [feature, { n, weight }] of featuresOf(text)) {
    const place = fnv1a(feature, 0) % dimensions
    const sign = fnv1a(feature, 0x9e3779b9) & 1 ? 1 : -1
    values[place] = (values[place] ?? 0) + sign * weight * (1 + Math.log(n))
  }
  const length = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0))
  return Array.from(values, (value) => (length === 0 ? 0 : value / length))
}
