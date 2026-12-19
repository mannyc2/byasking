/**
 * Holds the space of something that is loading, so the page doesn't jump.
 * It's still: no shimmer. Screen readers skip it, so say "Loading" beside
 * it in a live region.
 */
import { type TypeRole, type } from "../tokens.ts"

export interface SkeletonOptions {
  /** The text it stands in for. Body when not given. */
  readonly role?: TypeRole
  readonly lines?: number
  /** A block this many px high instead of lines: a picture, a card. */
  readonly height?: number
}

export interface SkeletonLine {
  readonly width: "100%" | "60%"
  /** The line's own height, and the bar drawn in the middle of it. */
  readonly height: number
  readonly bar: number
}

/** The lines to draw. The last of several is shorter, as the end of a paragraph is. */
export const skeletonLines = (o: SkeletonOptions): ReadonlyArray<SkeletonLine> => {
  const [size, lineHeight] = type[o.role ?? "body"]
  const count = o.lines ?? 1
  return Array.from({ length: count }, (_, i) => ({
    width: count > 1 && i === count - 1 ? "60%" : "100%",
    height: Math.round(size * lineHeight),
    bar: Math.round(size * 0.7)
  }))
}
