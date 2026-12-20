/** Words from a source, set to be read, with what the tutor marked and what the learner did to them. */
import type { PressableOptions, Signal } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { PassageNoteOptions } from "../passage-note/passage-note.logic.ts"
import { type RefRange, type RefSpan, type RefUnit, spanIn } from "./refs.logic.ts"

export const PassageState = UiSchema.TaggedEnum({
  Reading: {},
  /** A press anywhere in a unit picks it: the tutor asked for a passage, or the learner is about to mark one. */
  Selecting: {},
  Selected: { startRef: Schema.String, endRef: Schema.String }
})
export type PassageState = typeof PassageState.Type

/** Words the tutor points at. They're looked up in the unit, and not drawn when they aren't there. */
export interface PassagePhrase {
  readonly ref: string
  readonly words: string
  readonly signal: Signal
}

export interface PassageOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** Where it's from, for screen readers: "Meno". */
  readonly source: string
  readonly units: ReadonlyArray<RefUnit>
  /** `excerpt` is the few lines in question. `full` is the whole text, with its headings. */
  readonly extent?: "excerpt" | "full"
  readonly state?: PassageState
  /** The unit a link or a jump went to. */
  readonly at?: string | undefined
  readonly phrases?: ReadonlyArray<PassagePhrase>
  /** What the learner highlighted. */
  readonly highlights?: ReadonlyArray<RefSpan>
  readonly notes?: ReadonlyArray<PassageNoteOptions<M>>
  /** A unit was pressed. Answer with `pressUnit`. Left out, the text is only to read. */
  readonly onPress?: ((ref: string) => M) | undefined
  /** What can be done with the selection, under its last unit. */
  readonly actions?: ReadonlyArray<PressableOptions<M>> | undefined
}

const indexOf = (units: ReadonlyArray<RefUnit>, ref: string) => units.findIndex((unit) => unit.ref === ref)

/**
 * What pressing a unit does. The first press picks it, the second picks up to
 * there, and a third starts again. Pressing the only one picked lets go of it.
 */
export const pressUnit = (state: PassageState, ref: string, units: ReadonlyArray<RefUnit>): PassageState => {
  if (!PassageState.is("Selected")(state) || state.startRef !== state.endRef) {
    return PassageState.Selected({ startRef: ref, endRef: ref })
  }
  if (state.startRef === ref) return PassageState.Selecting()
  return indexOf(units, ref) < indexOf(units, state.startRef)
    ? PassageState.Selected({ startRef: ref, endRef: state.startRef })
    : PassageState.Selected({ startRef: state.startRef, endRef: ref })
}

/** The selection as a range to cite, once there is one. */
export const selectedRange = (state: PassageState): RefRange | undefined =>
  PassageState.is("Selected")(state) ? { from: state.startRef, to: state.endRef } : undefined

/** Text with the same marks all the way through. */
export interface PassageSegment {
  readonly text: string
  /** The learner's highlight comes first, so it's drawn around the tutor's mark. */
  readonly signals: ReadonlyArray<Signal>
}

/** Cuts a unit's text wherever a mark starts or ends. */
export const segmentsOf = (
  unit: RefUnit,
  { highlights = [], phrases = [] }: Pick<PassageOptions<never>, "highlights" | "phrases">
): ReadonlyArray<PassageSegment> => {
  const own: Signal = { state: "own" }
  const marks = [
    ...highlights.filter(({ ref }) => ref === unit.ref).map((span) => ({ span, signal: own })),
    ...phrases
      .filter(({ ref }) => ref === unit.ref)
      .flatMap(({ signal, words }) => {
        const span = spanIn(unit, words)
        return span === undefined ? [] : [{ span, signal }]
      })
  ]
  const cuts = [0, unit.text.length, ...marks.flatMap(({ span }) => [span.start, span.end])]
  const places = [...new Set(cuts)].filter((at) => at >= 0 && at <= unit.text.length).sort((a, b) => a - b)
  return places.slice(1).map((end, i) => {
    const start = places[i] ?? 0
    return {
      text: unit.text.slice(start, end),
      signals: marks.filter(({ span }) => span.start <= start && end <= span.end).map(({ signal }) => signal)
    }
  })
}

/** One unit, as both surfaces draw it. */
export interface PassageLine<M> {
  readonly unit: RefUnit
  /** Drawn above the first unit it covers. */
  readonly heading?: string | undefined
  readonly segments: ReadonlyArray<PassageSegment>
  /** Which edges of the ring around the selection it has. */
  readonly selected?: { readonly first: boolean; readonly last: boolean } | undefined
  readonly current: boolean
  readonly onPress?: M | undefined
  readonly notes: ReadonlyArray<PassageNoteOptions<M>>
  readonly actions: ReadonlyArray<PressableOptions<M>>
}

/** Whether a press anywhere in a unit picks it, and not only on its reference. */
export const isPicking = ({ onPress, state }: Pick<PassageOptions<unknown>, "onPress" | "state">): boolean =>
  onPress !== undefined && state !== undefined && !PassageState.is("Reading")(state)

export const passageLines = <M>(o: PassageOptions<M>): ReadonlyArray<PassageLine<M>> => {
  const range = o.state === undefined ? undefined : selectedRange(o.state)
  const first = range === undefined ? -1 : indexOf(o.units, range.from)
  const last = range === undefined ? -1 : indexOf(o.units, range.to)
  return o.units.map((unit, i) => ({
    unit,
    heading: o.extent === "full" && unit.heading !== o.units[i - 1]?.heading ? unit.heading : undefined,
    segments: segmentsOf(unit, o),
    selected: first !== -1 && first <= i && i <= last ? { first: i === first, last: i === last } : undefined,
    current: o.at === unit.ref,
    onPress: o.onPress?.(unit.ref),
    notes: (o.notes ?? []).filter(({ ref }) => ref === unit.ref),
    actions: i === last ? (o.actions ?? []) : []
  }))
}
