import { splitters, type Unit } from "@tutor/core/corpus/splitters"
import type { ReferenceScheme } from "@tutor/core/ports/CorpusSearch"

/** A citable part of a text, beside the same part in the language it was written in, when the course carries it. */
export interface RefUnit extends Unit {
  readonly original: string | null
}

/** The original language of a translation, marked with the same references. It is kept only when the owner asks. */
export interface Parallel {
  readonly includeOriginal?: boolean | undefined
  readonly original?: string | null | undefined
}

/**
 * A text in the parts its scheme cites, with the original put beside its translation part by part. A part the original
 * doesn't have stands alone.
 */
export const splitSource = (
  scheme: ReferenceScheme,
  text: string,
  { includeOriginal = false, original }: Parallel = {}
): ReadonlyArray<RefUnit> => {
  const split = splitters[scheme]
  const theirs = new Map(includeOriginal && original ? split(original).units.map((part) => [part.ref, part.text]) : [])
  return split(text).units.map((part) => ({ ...part, original: theirs.get(part.ref) ?? null }))
}

export const splitStephanus = (text: string, parallel?: Parallel) => splitSource("stephanus", text, parallel)
export const splitBekker = (text: string, parallel?: Parallel) => splitSource("bekker", text, parallel)
export const splitByHeading = (text: string, parallel?: Parallel) => splitSource("heading", text, parallel)
