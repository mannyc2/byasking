/** One turn with the hosted tutor, for `take_turn`. */
import { Cause, Effect, Option, Stream } from "effect"
import { TutorAgent, type TurnServices } from "@tutor/agent"
import { CurrentPrincipal, takeTurn } from "@tutor/core"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"

const failedOnOurSide: AgentStreamEvent = {
  _tag: "Failed",
  error: "TurnFailed",
  message: "The turn stopped on our side. Fix: send your message again."
}

/** Anything that stops a turn but the page leaving ends it with a `Failed` of its own. */
const endingInWords = <R>(events: Stream.Stream<AgentStreamEvent, never, R>) =>
  Stream.catchCause(events, (cause) =>
    Cause.hasInterruptsOnly(cause)
      ? Stream.fromEffect(Effect.interrupt)
      : Stream.fromEffect(Effect.as(Effect.logError("An agent turn's stream failed", cause), failedOnOurSide))
  )

export const HostedTutor = takeTurn.layer(
  Effect.map(
    TutorAgent,
    (agent) =>
      ({ courseId, message, sessionId }) =>
        Effect.gen(function* () {
          const { learnerId } = yield* CurrentPrincipal
          // The turn outlives this handler, so it takes the request's services with it.
          const services = yield* Effect.context<TurnServices>()
          const events = agent.turn({
            learnerId,
            courseId,
            sessionId: Option.fromUndefinedOr(sessionId),
            message
          })
          return Stream.provideContext(endingInWords(events), services)
        })
  )
)
