/**
 * The reader's read and its keeping: a source's whole text from the API,
 * and the learner's highlights and notes on it, which stay on this phone.
 */
import { CourseId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Query } from "effect/ui"
import { ApiFailed, get, jsonCall } from "./api.ts"
import { Preferences, readSaved, writeSaved } from "./storage.ts"

/**
 * A source's whole text, as `GET /api/courses/:courseId/sources/:sourceId`
 * serves it: its facts, and its units by reference. A server without the
 * route answers 404, and the screen says the source isn't there.
 */
export const SourceText = Schema.Struct({
  source: Schema.Struct({
    title: Schema.String,
    edition: Schema.String,
    translator: Schema.optional(Schema.NullOr(Schema.String)),
    licence: Schema.optional(Schema.NullOr(Schema.String))
  }),
  units: Schema.Array(
    Schema.Struct({ ref: Schema.String, text: Schema.String, heading: Schema.optional(Schema.NullOr(Schema.String)) })
  )
})
export type SourceText = typeof SourceText.Type

export class ReadSource extends Query.Service<ReadSource>()("tutor/ios/ReadSource", {
  args: { courseId: CourseId, sourceId: Schema.String },
  success: SourceText,
  error: ApiFailed,
  staleTime: "10 minutes"
}) {
  static readonly layer = this.toLayer(
    Effect.map(HttpClient.HttpClient, (http) => ({ courseId, sourceId }) => {
      const path = `/api/courses/${encodeURIComponent(courseId)}/sources/${encodeURIComponent(sourceId)}`
      return jsonCall(SourceText, get(path)).pipe(Effect.provideService(HttpClient.HttpClient, http))
    })
  )
}

/** The units as the reader takes them: a heading only where the text has one. */
export const unitsOf = ({ units }: SourceText) =>
  units.map(({ heading, ref, text }) =>
    heading === undefined || heading === null ? { ref, text } : { ref, text, heading }
  )

/** The source's facts, leaving out the ones it doesn't have. */
export const detailsOf = ({ source: { edition, licence, translator } }: SourceText) => ({
  edition,
  ...(typeof translator === "string" ? { translator } : {}),
  ...(typeof licence === "string" ? { licence } : {})
})

/** What the learner marked in one source. This phone keeps them; they aren't sent anywhere. */
export const Marks = Schema.Struct({
  highlights: Schema.Array(Schema.Struct({ ref: Schema.String, start: Schema.Int, end: Schema.Int })),
  notes: Schema.Array(Schema.Struct({ ref: Schema.String, text: Schema.String }))
})
export type Marks = typeof Marks.Type

export const NO_MARKS: Marks = { highlights: [], notes: [] }

/** Where one source's marks are kept: the same key the web app uses in its browser. */
export const marksKey = (courseId: string, sourceId: string) => `tutor:marks:${courseId}:${sourceId}`

/** A note on a unit, or a change to one: there's one note a unit. An empty note takes it away. */
export const withNote = (marks: Marks, ref: string, text: string): Marks => ({
  ...marks,
  notes: [
    ...marks.notes.filter((note) => note.ref !== ref),
    ...(text.trim() === "" ? [] : [{ ref, text: text.trim() }])
  ]
})

const Place = { courseId: Schema.String, sourceId: Schema.String }

/** The marks this phone keeps for a source, or none. */
export class RestoreMarks extends Command.Service<RestoreMarks>()("tutor/ios/RestoreMarks", {
  args: Place,
  success: Marks
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Preferences,
      (store) =>
        ({ courseId, sourceId }: { readonly courseId: string; readonly sourceId: string }) =>
          readSaved(Marks, marksKey(courseId, sourceId), NO_MARKS).pipe(Effect.provideService(Preferences, store))
    )
  )
}

/** Keeps the marks for the next time the source is open. */
export class KeepMarks extends Command.Service<KeepMarks>()("tutor/ios/KeepMarks", {
  args: { ...Place, marks: Marks },
  mode: "queue"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Preferences,
      (store) =>
        ({
          courseId,
          marks,
          sourceId
        }: {
          readonly courseId: string
          readonly sourceId: string
          readonly marks: Marks
        }) =>
          writeSaved(Marks, marksKey(courseId, sourceId), marks).pipe(Effect.provideService(Preferences, store))
    )
  )
}

export const keepMarks = (to: { readonly courseId: string; readonly sourceId: string }, marks: Marks) =>
  KeepMarks.make({ courseId: to.courseId, sourceId: to.sourceId, marks }).pipe(Command.asNoop)

export const ReaderLive = Layer.mergeAll(ReadSource.layer, RestoreMarks.layer, KeepMarks.layer)
