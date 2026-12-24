/** What the studio asks of the server that no other page does. A write says what it touched, so the panels read it again. */
import { apiCommand, apiQuery } from "@tutor/client/api"
import { newEventId } from "@tutor/client/ids"
import { GetCourse, ListCourses } from "@tutor/client/reads"
import { SkillMapChange, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ApiClient, asApiFailed } from "@tutor/core/client"
import { CourseId, CourseVersion } from "@tutor/domain"
import { Effect, Result, Schema } from "effect"
import { Command } from "effect/ui"

/** The course's texts. */
export class ListSources extends apiQuery<ListSources>()("open", "list_sources", { staleTime: "10 seconds" }) {}

export class AddSource extends apiCommand<AddSource>()("write", "add_source", {
  mode: "queue",
  invalidates: ({ courseId }) => [ListSources.entry({ courseId })]
}) {}

/** What a text says about itself. Nothing is saved. Another text stops the reading of the one before it. */
export class DescribeText extends apiCommand<DescribeText>()("write", "describe_text", { mode: "switch" }) {}

/** How the model would change the map. Nothing is saved. A new question stops the one before it. */
export class ProposeMapChanges extends apiCommand<ProposeMapChanges>()("write", "propose_map_changes", {
  mode: "switch"
}) {}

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
    Effect.map(
      ApiClient,
      ({ write }) =>
        ({ courseId, edits, version }) =>
          Effect.gen(function* () {
            let expectedVersion = version
            let view: SkillMapView | null = null
            for (const [sent, edit] of edits.entries()) {
              const payload = { eventId: yield* newEventId, expectedVersion, edit }
              const answer = yield* Effect.result(asApiFailed(write.edit_skill_map({ params: { courseId }, payload })))
              if (Result.isFailure(answer)) {
                return SaveOutcome.cases.Stopped.make({ sent, view, status: answer.failure.status })
              }
              view = answer.success
              expectedVersion = view.version
            }
            return SaveOutcome.cases.Saved.make({ view })
          })
    )
  )
}
