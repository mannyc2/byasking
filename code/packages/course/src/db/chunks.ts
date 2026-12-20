import { asc, and, gte, lt, type SQL, sql } from "drizzle-orm"
import type { CorpusChunk, PassageUnit } from "@tutor/core/ports/CorpusSearch"
import { chunks } from "./schema.ts"

/** Names a text by the start of its hash. 128 bits, so a chunk's id fits the 64 bytes Vectorize allows. */
export const textKeyOf = (sha256: string): string => sha256.slice(0, 32)

/** A chunk's id: its text, then its place in it, padded so that ids sort in reading order. */
export const chunkId = (textKey: string, seq: number): string => `${textKey}:${String(seq).padStart(6, "0")}`

/** A text's chunks, as a range of ids: `;` is the character after `:`. */
export const ofText = (textKey: string): SQL | undefined =>
  and(gte(chunks.chunkId, `${textKey}:`), lt(chunks.chunkId, `${textKey};`))

export const inReadingOrder = asc(chunks.chunkId)

/** `holdsRef` from the core port, in SQL: whether a place names this chunk's unit or something it is part of. */
export const holds = (place: string): SQL => {
  const under = /\d$/.test(place) ? ["a", "b", "c", "d", "e", "."] : ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]
  const next = sql`substr(${chunks.ref}, ${place.length + 1}, 1)`
  return sql`substr(${chunks.ref}, 1, ${place.length}) = ${place} AND ${next} IN (${sql.join(
    ["", ...under].map((character) => sql.raw(`'${character}'`)),
    sql`, `
  )})`
}

/** About two pages of print: enough for a passage to make sense, little enough to rank closely. */
const CHUNK = 2000

/** Cuts a long text between words. The pieces put back together are the text. */
const pieces = (text: string): ReadonlyArray<string> => {
  const cut: Array<string> = []
  let rest = text
  while (rest.length > CHUNK) {
    const gap = Math.max(rest.lastIndexOf("\n", CHUNK), rest.lastIndexOf(" ", CHUNK)) + 1
    // A cut inside a surrogate pair would break the character.
    const end = gap > CHUNK / 2 ? gap : /[\uD800-\uDBFF]/.test(rest.charAt(CHUNK - 1)) ? CHUNK - 1 : CHUNK
    cut.push(rest.slice(0, end))
    rest = rest.slice(end)
  }
  return [...cut, rest]
}

/** Cuts a text's units into chunks. The original is cut beside its translation, and pads whichever is shorter. */
export const chunksOf = (units: ReadonlyArray<PassageUnit>): ReadonlyArray<Omit<CorpusChunk, "courseId">> =>
  units
    .flatMap(({ original, ref, text }) => {
      const [ours, theirs] = [pieces(text), original === null ? [] : pieces(original)]
      return Array.from({ length: Math.max(ours.length, theirs.length) }, (_, i) => ({
        ref,
        text: ours[i] ?? "",
        original: original === null ? null : (theirs[i] ?? "")
      }))
    })
    .map((chunk, seq) => ({ ...chunk, seq }))

/** Puts chunks back together into the units they were cut from. */
export const unitsOf = (
  rows: ReadonlyArray<{ readonly ref: string; readonly text: string; readonly originalText: string | null }>
): ReadonlyArray<PassageUnit> => {
  const units: Array<PassageUnit> = []
  for (const { originalText, ref, text } of rows) {
    const last = units.at(-1)
    if (last?.ref !== ref) units.push({ ref, text, original: originalText })
    else {
      const original = last.original === null ? originalText : last.original + (originalText ?? "")
      units[units.length - 1] = { ref, text: last.text + text, original }
    }
  }
  return units
}
