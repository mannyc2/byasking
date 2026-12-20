import { CourseId } from "@tutor/domain"
import { Effect, Option, Result, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Component, Query } from "effect/ui"
import { ApiFailed } from "./apiClient.ts"
import { get, jsonCall } from "./http.ts"

/**
 * A source's whole text, as Wave 3's course lane serves it at `GET /api/courses/:courseId/sources/:sourceId`: its
 * facts, and its units by reference. Until the route is on the server it answers 404, and the page says so.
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

export class ReadSource extends Query.Service<ReadSource>()("tutor/web/ReadSource", {
  args: { courseId: CourseId, sourceId: Schema.String },
  success: SourceText,
  error: ApiFailed,
  staleTime: "10 minutes"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpClient.HttpClient,
      (http) =>
        ({ courseId, sourceId }) =>
          jsonCall(
            SourceText,
            get(`/api/courses/${encodeURIComponent(courseId)}/sources/${encodeURIComponent(sourceId)}`)
          ).pipe(Effect.provideService(HttpClient.HttpClient, http))
    )
  )
}

/** The units as the reader takes them: a heading only where the text has one. */
export const unitsOf = ({ units }: SourceText) =>
  units.map(({ heading, ref, text }) =>
    heading === undefined || heading === null ? { ref, text } : { ref, text, heading }
  )

/** What the learner marked in one source. This browser keeps them; they aren't sent anywhere. */
export const Marks = Schema.Struct({
  highlights: Schema.Array(Schema.Struct({ ref: Schema.String, start: Schema.Int, end: Schema.Int })),
  notes: Schema.Array(Schema.Struct({ ref: Schema.String, text: Schema.String }))
})
export type Marks = typeof Marks.Type

export const NO_MARKS: Marks = { highlights: [], notes: [] }

const marksKey = (courseId: string, sourceId: string) => `tutor:marks:${courseId}:${sourceId}`

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Marks))

/** The marks this browser keeps for a source. None, when it keeps none or blocks storage. */
export const savedMarks = (courseId: string, sourceId: string): Marks =>
  Result.try(() => globalThis.localStorage.getItem(marksKey(courseId, sourceId))).pipe(
    Result.getOrElse(() => null),
    (raw) => (raw === null ? NO_MARKS : Option.getOrElse(decode(raw), () => NO_MARKS))
  )

/** Keeps the marks for the next visit. A browser that blocks storage keeps them for this one only. */
export const KeepMarks = Command.make(
  "KeepMarks",
  { args: { courseId: Schema.String, sourceId: Schema.String, marks: Marks } },
  ({ courseId, marks, sourceId }) =>
    Effect.sync(() => {
      Result.try(() => globalThis.localStorage.setItem(marksKey(courseId, sourceId), JSON.stringify(marks)))
      return Component.noop
    })
)

export const keepMarks = (to: { readonly courseId: string; readonly sourceId: string }, marks: Marks) =>
  KeepMarks.make({ courseId: to.courseId, sourceId: to.sourceId, marks })

/** The source's facts, leaving out the ones it doesn't have. */
export const detailsOf = ({ source: { edition, licence, translator } }: SourceText) => ({
  edition,
  ...(typeof translator === "string" ? { translator } : {}),
  ...(typeof licence === "string" ? { licence } : {})
})

/** A note on a unit, or a change to one: there's one note a unit. */
export const withNote = (marks: Marks, ref: string, text: string): Marks => ({
  ...marks,
  notes: [
    ...marks.notes.filter((note) => note.ref !== ref),
    ...(text.trim() === "" ? [] : [{ ref, text: text.trim() }])
  ]
})
