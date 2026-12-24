/**
 * What a session sends and reads besides its socket: the course and what's on
 * its stage, the learner's answers, steers and the nodes they take off the
 * map. An answer that gets no reply at all is held in the outbox under its
 * own event id, so once it's sent it counts once, however often it's tried.
 */
import { type SubmitAnswer } from "@tutor/core/ports/StageStore"
import { Effect, Schema } from "effect"
import { Command } from "effect/ui"
import { isOffline } from "./api.ts"
import { Outbox } from "./outbox.ts"
import { newEventId } from "@tutor/client/ids"
import { answerArgs, AnswerNotSent, SessionFeed } from "@tutor/client/stage"

/** How an answer went: it arrived, or it waits in the outbox for the network. */
export const AnswerSent = Schema.Struct({ held: Schema.Boolean })

export class SendAnswer extends Command.Service<SendAnswer>()("tutor/ios/SendAnswer", {
  args: answerArgs,
  success: AnswerSent,
  error: AnswerNotSent
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feed = yield* SessionFeed
      const outbox = yield* Outbox
      return ({ again, beatId, content, sessionId }) =>
        Effect.gen(function* () {
          const eventId = again ?? (yield* newEventId)
          const answer: SubmitAnswer = { eventId, sessionId, beatId, ...content }
          const sent = yield* Effect.result(feed.answer(answer))
          if (sent._tag === "Success") return { held: false }
          if (!isOffline(sent.failure)) return yield* new AnswerNotSent({ eventId, status: sent.failure.status })
          // No reply at all: it goes when the network is back, under the same id.
          yield* outbox.hold(answer)
          return { held: true }
        })
    })
  )
}
