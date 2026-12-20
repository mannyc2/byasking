/** What the learner sends from the stage. Each says how it went, so the page never has to guess. */
import { Effect, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Command } from "effect/ui"
import { CourseId, EventId, SessionHandle } from "@tutor/domain"
import { AnswerContent, BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { ApiFailed } from "../services/apiClient.ts"
import { SessionFeed } from "./SessionFeed.ts"

/** An answer that didn't arrive, or that may have. Sent again under the same id, it counts once. */
export class AnswerNotSent extends Schema.TaggedError<AnswerNotSent, { readonly brand: unique symbol }>()(
  "AnswerNotSent",
  { eventId: EventId, status: Schema.Int }
) {}

export class SendAnswer extends Command.Service<SendAnswer>()("tutor/web/SendAnswer", {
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
    Effect.gen(function* () {
      const feed = yield* SessionFeed
      const random = yield* SecureRandom.SecureRandom
      return ({ again, beatId, content, courseId, sessionId }) =>
        Effect.flatMap(
          again === null ? Effect.map(random.uuidV4(), (id) => EventId.make(id)) : Effect.succeed(again),
          (eventId) =>
            feed.answer(courseId, { eventId, sessionId, beatId, ...content }).pipe(
              Effect.asVoid,
              Effect.mapError(({ status }) => new AnswerNotSent({ eventId, status }))
            )
        )
    })
  )
}

export class SendSteer extends Command.Service<SendSteer>()("tutor/web/SendSteer", {
  args: { courseId: CourseId, sessionId: SessionHandle, signal: SteerSignal },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SessionFeed,
      (feed) =>
        ({ courseId, ...steer }) =>
          Effect.asVoid(feed.steer(courseId, steer))
    )
  )
}

/** Takes one of the learner's own nodes off the map. The stage says so once it has. */
export class RemoveOwnNode extends Command.Service<RemoveOwnNode>()("tutor/web/RemoveOwnNode", {
  args: { courseId: CourseId, nodeId: NodeId },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SessionFeed,
      (feed) =>
        ({ courseId, nodeId }) =>
          Effect.asVoid(feed.removeOwnNode(courseId, nodeId))
    )
  )
}
