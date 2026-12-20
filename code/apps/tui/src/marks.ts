/** What the learner marked in a course's texts. This machine keeps it. It isn't sent anywhere. */
import { Effect, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { KeptFiles, keptJson, NotKept } from "./config.ts"

export const Marks = Schema.Struct({
  highlights: Schema.Array(Schema.Struct({ ref: Schema.String, start: Schema.Int, end: Schema.Int })),
  notes: Schema.Array(Schema.Struct({ ref: Schema.String, text: Schema.String }))
})
export type Marks = typeof Marks.Type

export const NO_MARKS: Marks = { highlights: [], notes: [] }

const marksFile = keptJson("marks.json", Schema.Record(Schema.String, Marks), {})
const of = { courseId: Schema.String, sourceId: Schema.String }
const placeOf = ({ courseId, sourceId }: { readonly courseId: string; readonly sourceId: string }) =>
  `${courseId}:${sourceId}`

export class GetMarks extends Query.Service<GetMarks>()("tutor/tui/GetMarks", {
  args: of,
  success: Marks,
  staleTime: "1 hour"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      KeptFiles,
      (files) => (source) =>
        Effect.map(Effect.provideService(marksFile.read, KeptFiles, files), (all) => all[placeOf(source)] ?? NO_MARKS)
    )
  )
}

export class KeepMarks extends Command.Service<KeepMarks>()("tutor/tui/KeepMarks", {
  args: { ...of, marks: Marks },
  error: NotKept,
  mode: "queue"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      KeptFiles,
      (files) =>
        ({ marks, ...source }) =>
          marksFile.read.pipe(
            Effect.flatMap((all) => marksFile.write({ ...all, [placeOf(source)]: marks })),
            Effect.provideService(KeptFiles, files)
          )
    )
  )
}

/** A note on a unit, or a change to one: there's one note a unit, and an empty one is none. */
export const withNote = (marks: Marks, ref: string, text: string): Marks => ({
  ...marks,
  notes: [
    ...marks.notes.filter((note) => note.ref !== ref),
    ...(text.trim() === "" ? [] : [{ ref, text: text.trim() }])
  ]
})
