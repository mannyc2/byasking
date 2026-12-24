/** What the studio changes on the server. Each command says what it touched, so the panels read it again. */
import { DescribeText, MapProposal, ProposeMapChanges, TextDescription } from "@tutor/core/capabilities/authoring"
import { SharedCourse, Visibility } from "@tutor/core/capabilities/catalogue"
import { SkillMapChange, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ReferenceScheme, SourceAdded } from "@tutor/core/ports/CorpusSearch"
import { CourseId, CourseVersion } from "@tutor/domain"
import { Context, Effect, Layer, Result, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Command } from "effect/ui"
import { ApiFailed } from "@tutor/core/client"
import { GetCourseLearners } from "../course/learners.ts"
import { StudioApi } from "./api.ts"
import { StudioDetails, StudioSources } from "./reads.ts"
import { GetCourse, ListCourses } from "@tutor/client/reads"
import { newEventId } from "@tutor/client/ids"

/** How a save went: every change on the server, or the first one that wasn't and how many went before it. */
export const SaveOutcome = Schema.TaggedUnion({
  Saved: { view: Schema.NullOr(SkillMapView) },
  Stopped: { sent: Schema.Int, view: Schema.NullOr(SkillMapView), status: Schema.Int }
})
export type SaveOutcome = typeof SaveOutcome.Type

/**
 * Sends the pending changes one at a time, in order, each against the version the one before it made. The first
 * refusal stops the rest, which stay unsent: a 409 means someone else changed the map since it was read.
 */
export class SaveSkillMap extends Command.Service<SaveSkillMap>()("tutor/web/studio/SaveSkillMap", {
  args: { courseId: CourseId, version: CourseVersion, edits: Schema.Array(SkillMapChange) },
  success: SaveOutcome,
  mode: "queue",
  invalidates: ({ courseId }) => [GetCourse.entry({ courseId }), ListCourses]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* StudioApi
      const random = yield* SecureRandom.SecureRandom
      const eventId = newEventId.pipe(
        Effect.provideService(SecureRandom.SecureRandom, random),
        Effect.mapError(() => new ApiFailed({ status: 0 }))
      )
      return ({ courseId, edits, version }) =>
        Effect.gen(function* () {
          let expectedVersion = version
          let view: SkillMapView | null = null
          for (const [sent, edit] of edits.entries()) {
            const answer = yield* Effect.result(
              Effect.flatMap(eventId, (id) => api.editSkillMap({ eventId: id, courseId, expectedVersion, edit }))
            )
            if (Result.isFailure(answer)) {
              return SaveOutcome.cases.Stopped.make({ sent, view, status: answer.failure.status })
            }
            view = answer.success
            expectedVersion = view.version
          }
          return SaveOutcome.cases.Saved.make({ view })
        })
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}

export class AddStudioSource extends Command.Service<AddStudioSource>()("tutor/web/studio/AddStudioSource", {
  args: {
    courseId: CourseId,
    title: Schema.String,
    licence: Schema.String,
    edition: Schema.String,
    translator: Schema.String,
    referenceScheme: ReferenceScheme,
    text: Schema.String
  },
  success: SourceAdded,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId }) => [StudioSources.entry({ courseId })]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId, ...source }) =>
          api.addSource(courseId, source)
    )
  )
}

/** Shares the course as it is now, as a new version. */
export class PublishStudio extends Command.Service<PublishStudio>()("tutor/web/studio/PublishStudio", {
  args: { courseId: CourseId, visibility: Visibility, rightsConfirmed: Schema.Boolean, summary: Schema.String },
  success: SharedCourse,
  error: ApiFailed,
  mode: "switch",
  invalidates: ({ courseId }) => [StudioDetails.entry({ courseId }), GetCourseLearners.entry({ courseId })]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId, ...terms }) =>
          api.publish(courseId, terms)
    )
  )
}

/** What the assistant would change about the map. A new question stops the one before it. */
export class ProposeMap extends Command.Service<ProposeMap>()("tutor/web/studio/ProposeMap", {
  args: ProposeMapChanges.fields,
  success: MapProposal,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(Effect.map(StudioApi, (api) => (asked) => api.proposeMap(asked)))
}

/** What a text says about itself. Another text stops the reading of the one before it. */
export class ReadDetails extends Command.Service<ReadDetails>()("tutor/web/studio/ReadDetails", {
  args: DescribeText.fields,
  success: TextDescription,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(Effect.map(StudioApi, (api) => (text) => api.describeText(text)))
}

/** The browser wouldn't let the page write to the clipboard. */
export class ClipboardRefused extends Schema.TaggedError<ClipboardRefused, { readonly brand: unique symbol }>()(
  "ClipboardRefused",
  {}
) {}

/** Where a copied link goes. The browser's clipboard, unless a test gives another. */
export const Clipboard = Context.Reference<{ readonly write: (text: string) => Effect.Effect<void, ClipboardRefused> }>(
  "@tutor/web/studio/writes/Clipboard",
  {
    defaultValue: () => ({
      write: (text) =>
        Effect.tryPromise({
          try: () => globalThis.navigator.clipboard.writeText(text),
          catch: () => new ClipboardRefused()
        })
    })
  }
)

/** Every write and read the studio makes, over the page's HttpClient. */
export const StudioLive = Layer.mergeAll(
  StudioSources.layer,
  StudioDetails.layer,
  SaveSkillMap.layer,
  AddStudioSource.layer,
  PublishStudio.layer,
  ProposeMap.layer,
  ReadDetails.layer
).pipe(Layer.provideMerge(StudioApi.layer))
