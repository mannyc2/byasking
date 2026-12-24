/** The learner's highlights and notes on a source, and where a device keeps them. */
import { type PassageState, type RefUnit, selectedRange, unitsIn, wholeUnit } from "@tutor/ui/corpus/logic"
import { Schema } from "effect"
import { Command } from "effect/ui"

/** What the learner marked in one source. The device keeps them; they aren't sent anywhere. */
export const Marks = Schema.Struct({
  highlights: Schema.Array(Schema.Struct({ ref: Schema.String, start: Schema.Int, end: Schema.Int })),
  notes: Schema.Array(Schema.Struct({ ref: Schema.String, text: Schema.String }))
})
export type Marks = typeof Marks.Type

export const NO_MARKS: Marks = { highlights: [], notes: [] }

type Units = ReadonlyArray<RefUnit>

/** A note on a unit, or a change to one: there's one note a unit, and an empty one is none. */
export const withNote = (marks: Marks, ref: string, text: string): Marks => ({
  ...marks,
  notes: [
    ...marks.notes.filter((note) => note.ref !== ref),
    ...(text.trim() === "" ? [] : [{ ref, text: text.trim() }])
  ]
})

/** The marks with every one of these units highlighted whole. */
export const withHighlights = (marks: Marks, units: Units): Marks => {
  const spans = units.map(wholeUnit)
  const others = marks.highlights.filter(({ ref }) => !spans.some((span) => span.ref === ref))
  return { ...marks, highlights: [...others, ...spans] }
}

export const noteOn = (marks: Marks, ref: string) => marks.notes.find((note) => note.ref === ref)?.text ?? ""

/** The units the learner picked, once there are any. */
export const picked = (passage: PassageState, units: Units) => {
  const range = selectedRange(passage)
  return range === undefined ? [] : unitsIn(units, range)
}

const Place = { courseId: Schema.String, sourceId: Schema.String }
export type Place = Schema.Struct.Type<typeof Place>

/** Where one source's marks are kept: the same key in a browser and on a phone. */
export const marksKey = ({ courseId, sourceId }: Place) => `tutor:marks:${courseId}:${sourceId}`

/** The marks this device keeps for a source, or none. */
export class RestoreMarks extends Command.Service<RestoreMarks>()("tutor/RestoreMarks", {
  args: Place,
  success: Marks
}) {}

/** Keeps the marks for the next time the source is open. */
export class KeepMarks extends Command.Service<KeepMarks>()("tutor/KeepMarks", {
  args: { ...Place, marks: Marks },
  mode: "queue"
}) {}
