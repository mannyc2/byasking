/**
 * Answers that waited for the network. One made with no signal is held here,
 * kept across launches, and sent in order once the API answers again. The app
 * shows how many are waiting.
 */
import { ApiClient, asApiFailed } from "@tutor/core/client"
import { SubmitAnswer } from "@tutor/core/ports/StageStore"
import { Context, Effect, Layer, Schema, Stream, SubscriptionRef } from "effect"
import { Command } from "effect/ui"
import { isOffline } from "./api.ts"
import { Preferences, readSaved, writeSaved } from "./storage.ts"

const Held = Schema.Array(SubmitAnswer)
const OUTBOX_KEY = "tutor:outbox"

/** How a flush went: how many were sent, how many the API refused (and were dropped), how many still wait. */
export const Flushed = Schema.Struct({ sent: Schema.Int, refused: Schema.Int, waiting: Schema.Int })
export type Flushed = typeof Flushed.Type

export class Outbox extends Context.Service<
  Outbox,
  {
    readonly waiting: Effect.Effect<ReadonlyArray<SubmitAnswer>>
    /** What waits now, then each change. */
    readonly changes: Stream.Stream<ReadonlyArray<SubmitAnswer>>
    readonly hold: (answer: SubmitAnswer) => Effect.Effect<void>
    /** Sends what waits, oldest first. It stops at the first that gets no answer, so the order holds. */
    readonly flush: Effect.Effect<Flushed>
  }
>()("@tutor/ios/services/outbox") {
  static readonly layer = Layer.effect(
    Outbox,
    Effect.gen(function* () {
      const client = yield* ApiClient
      const preferences = yield* Preferences
      const kept = <A, E>(effect: Effect.Effect<A, E, Preferences>) =>
        Effect.provideService(effect, Preferences, preferences)
      const held = yield* SubscriptionRef.make(yield* kept(readSaved(Held, OUTBOX_KEY, [])))
      const save = (all: ReadonlyArray<SubmitAnswer>) =>
        Effect.andThen(SubscriptionRef.set(held, all), kept(writeSaved(Held, OUTBOX_KEY, all)))
      const sendOne = ({ sessionId, ...payload }: SubmitAnswer) =>
        asApiFailed(client.write.submit_answer({ params: { sessionId }, payload }))
      const flush = Effect.gen(function* () {
        let sent = 0
        let refused = 0
        for (const answer of yield* SubscriptionRef.get(held)) {
          const result = yield* Effect.result(sendOne(answer))
          if (result._tag === "Failure" && isOffline(result.failure)) break
          if (result._tag === "Failure") refused += 1
          else sent += 1
          yield* save((yield* SubscriptionRef.get(held)).filter(({ eventId }) => eventId !== answer.eventId))
        }
        return { sent, refused, waiting: (yield* SubscriptionRef.get(held)).length }
      })
      return {
        waiting: SubscriptionRef.get(held),
        changes: Stream.concat(Stream.fromEffect(SubscriptionRef.get(held)), SubscriptionRef.changes(held)),
        hold: (answer) =>
          Effect.flatMap(SubscriptionRef.get(held), (all) =>
            all.some(({ eventId }) => eventId === answer.eventId) ? Effect.void : save([...all, answer])
          ),
        // One flush at a time, so nothing is sent twice.
        flush: flush.pipe(Effect.withSpan("Outbox.flush"))
      }
    })
  )
}

/** Sends what waits, as the network comes back. */
export class FlushOutbox extends Command.Service<FlushOutbox>()("tutor/ios/FlushOutbox", {
  success: Flushed,
  mode: "queue"
}) {
  static readonly layer = this.toLayer(Effect.map(Outbox, (outbox) => () => outbox.flush))
}

/** What the offline banner says of the writes that wait. */
export const waitingWords = (waiting: number): string | undefined =>
  waiting === 0
    ? undefined
    : waiting === 1
      ? "1 change will send when you're back."
      : `${waiting} changes will send when you're back.`
