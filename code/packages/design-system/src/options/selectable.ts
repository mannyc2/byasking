/**
 * Picking a stretch of a text by its reference units, such as 80d to 81a.
 * Pressing a unit picks it, and pressing another picks everything between
 * the two. The page holds what's picked, and everything here is worked out
 * from that, so a press means the same on every surface.
 */
import { Schema } from "effect"

/** A stretch of units, by the references it starts and ends at. Both are in it. */
export const SelectedSpan = Schema.Struct({ startRef: Schema.String, endRef: Schema.String })
export type SelectedSpan = typeof SelectedSpan.Type

/** The units of the text, in order. */
export type SelectableRefs = ReadonlyArray<string>

export interface SelectableOptions<M> {
  /** Stable, and unique in the component that draws it, so the keyboard keeps its place. */
  readonly key: string
  /** What is picked from, for screen readers: "Passage from Meno". */
  readonly label: string
  readonly refs: SelectableRefs
  readonly selected: SelectedSpan | null
  readonly disabled?: boolean
  /** `null` lets go of what was picked. The span always runs in the order of the text. */
  readonly onSelect: (span: SelectedSpan | null) => M
}

/** The span in the order of the text, or `null` when one of its ends isn't in it. */
export const orderSpan = (span: SelectedSpan | null, refs: SelectableRefs): SelectedSpan | null => {
  if (span === null) return null
  const [start, end] = [refs.indexOf(span.startRef), refs.indexOf(span.endRef)]
  if (start === -1 || end === -1) return null
  return start <= end ? span : { startRef: span.endRef, endRef: span.startRef }
}

/** Which edges of the ring around the span a unit has. `undefined` when it isn't picked. */
export const selectedEdges = (
  span: SelectedSpan | null,
  ref: string,
  refs: SelectableRefs
): { readonly first: boolean; readonly last: boolean } | undefined => {
  const ordered = orderSpan(span, refs)
  if (ordered === null) return undefined
  const at = refs.indexOf(ref)
  const [start, end] = [refs.indexOf(ordered.startRef), refs.indexOf(ordered.endRef)]
  return at !== -1 && start <= at && at <= end ? { first: at === start, last: at === end } : undefined
}

export const isSelected = (span: SelectedSpan | null, ref: string, refs: SelectableRefs): boolean =>
  selectedEdges(span, ref, refs) !== undefined

const only = (ref: string): SelectedSpan => ({ startRef: ref, endRef: ref })

/**
 * What pressing a unit picks. The first press picks it, the second picks up
 * to there, and a third starts again. Pressing the only one picked lets go.
 */
export const pressSpan = (span: SelectedSpan | null, ref: string, refs: SelectableRefs): SelectedSpan | null => {
  const ordered = orderSpan(span, refs)
  if (ordered === null || ordered.startRef !== ordered.endRef) return only(ref)
  return ordered.startRef === ref ? null : orderSpan({ startRef: ordered.startRef, endRef: ref }, refs)
}

/**
 * Moves one end of the span from one unit to another, as Shift with an arrow
 * does. The other end stays, and the two may cross.
 */
export const extendSpan = (
  span: SelectedSpan | null,
  from: string,
  to: string,
  refs: SelectableRefs
): SelectedSpan | null => {
  const ordered = orderSpan(span, refs)
  const stays = ordered?.endRef === from ? ordered.startRef : ordered?.startRef === from ? ordered.endRef : from
  return orderSpan({ startRef: stays, endRef: to }, refs)
}

/** The span as it's said: "80d", or "80d to 81a". */
export const spanWords = (span: SelectedSpan): string =>
  span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`

/** What a screen reader hears once the span changed. Nothing while nothing is picked. */
export const selectedWords = (span: SelectedSpan | null, refs: SelectableRefs): string => {
  const ordered = orderSpan(span, refs)
  return ordered === null ? "" : `Selected ${spanWords(ordered)}`
}

/** What pressing a unit would do, for a surface that can say so before the press. */
export const pressHint = (span: SelectedSpan | null, ref: string, refs: SelectableRefs): string => {
  const next = pressSpan(span, ref, refs)
  return next === null ? "Lets go of it" : `Selects ${spanWords(next)}`
}

/** The unit the keyboard stops at: where it was, or the end of the span, or the start of the text. */
export const selectStop = (at: string | null, span: SelectedSpan | null, refs: SelectableRefs): string | undefined => {
  if (at !== null && refs.includes(at)) return at
  return orderSpan(span, refs)?.endRef ?? refs[0]
}

/** A key and what was held with it. */
export interface SelectKey {
  readonly key: string
  readonly shift: boolean
}

const nextStop = (key: string, at: number, last: number): number | undefined => {
  switch (key) {
    case "ArrowDown":
      return Math.min(at + 1, last)
    case "ArrowUp":
      return Math.max(at - 1, 0)
    case "Home":
      return 0
    case "End":
      return last
    default:
      return undefined
  }
}

/**
 * What a key does at a unit: the unit the keyboard is at after it, and what's
 * picked. Up and Down move, and take the span along while Shift is held.
 * Enter and Space press, and Escape lets go. `undefined` when the key isn't
 * one of these, so the page can have it. Left and Right are the page's too.
 */
export const selectByKey = (
  { key, shift }: SelectKey,
  at: string,
  span: SelectedSpan | null,
  refs: SelectableRefs
): { readonly at: string; readonly span: SelectedSpan | null } | undefined => {
  if (key === "Enter" || key === " ") return { at, span: pressSpan(span, at, refs) }
  if (key === "Escape") return orderSpan(span, refs) === null ? undefined : { at, span: null }
  const index = refs.indexOf(at)
  const next = index === -1 ? undefined : nextStop(key, index, refs.length - 1)
  const to = next === undefined ? undefined : refs[next]
  if (to === undefined) return undefined
  return { at: to, span: shift ? extendSpan(span, at, to, refs) : span }
}
