/** What the learner sends from the stage. Each says how it went, so the screen never has to guess. */
import { Effect, Layer, Schema } from "effect"
import { Command } from "effect/ui"
import { CourseId, EventId, SessionHandle } from "@tutor/domain"
import { AnswerContent, BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { TutorTuiApi } from "../api.ts"
import { ApiFailed } from "../http.ts"

/** An answer that didn't arrive, or that may have. Sent again under the same id, it counts once. */
export class AnswerNotSent extends Schema.TaggedError<AnswerNotSent, { readonly brand: unique symbol }>()(
  "AnswerNotSent",
  { eventId: EventId, status: Schema.Int }
) {}

export class SendAnswer extends Command.Service<SendAnswer>()("tutor/tui/SendAnswer", {
  args: {
    courseId: CourseId,
    sessionId: SessionHandle,
    beatId: BeatId,
    content: AnswerContent,
    /** The id of a try that failed, to send the same answer again. `null` for a new one. */
    again: Schema.NullOr(EventId)
  },
  success: Schema.Void,
  error: AnswerNotSent
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      TutorTuiApi,
      (api) =>
        ({ again, beatId, content, courseId, sessionId }) =>
          Effect.flatMap(again === null ? api.newEventId : Effect.succeed(again), (eventId) =>
            api.answer(courseId, { eventId, sessionId, beatId, ...content }).pipe(
              Effect.asVoid,
              Effect.mapError(({ status }) => new AnswerNotSent({ eventId, status }))
            )
          )
    )
  )
}

export class SendSteer extends Command.Service<SendSteer>()("tutor/tui/SendSteer", {
  args: { courseId: CourseId, sessionId: SessionHandle, signal: SteerSignal },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      TutorTuiApi,
      (api) =>
        ({ courseId, ...steer }) =>
          Effect.asVoid(api.steer(courseId, steer))
    )
  )
}

/** Takes one of the learner's own nodes off the map. The stage says so once it has. */
export class RemoveOwnNode extends Command.Service<RemoveOwnNode>()("tutor/tui/RemoveOwnNode", {
  args: { courseId: CourseId, nodeId: NodeId },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      TutorTuiApi,
      (api) =>
        ({ courseId, nodeId }) =>
          Effect.asVoid(api.removeOwnNode(courseId, nodeId))
    )
  )
}

export const SessionWritesLive = Layer.mergeAll(SendAnswer.layer, SendSteer.layer, RemoveOwnNode.layer)
