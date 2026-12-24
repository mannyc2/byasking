import { Array as Arr, Context, DateTime, Effect, Layer, Schema, type Stream } from "effect"
import { Digest } from "effect/crypto"
import { AnalyticsSink, AnalyticsSinkError } from "@tutor/core"
import { AnalyticsFact } from "@tutor/domain"
import { decodeBatch, type QueueMessage } from "./messages.ts"

const encodeLine = Schema.encodeSync(Schema.fromJsonString(AnalyticsFact))
/**
 * One write can append several events under its eventId, and `seq` tells them apart. Each learner's client picks its own
 * event ids, so two learners can use the same one, and the pseudonym tells those apart.
 */
const factKey = (fact: AnalyticsFact) => `${fact.cohortId}:${fact.eventId}:${fact.seq}`
const dayOf = (fact: AnalyticsFact) => DateTime.formatIsoDateUtc(fact.occurredAt)

/** Where fact files go: the analytics bucket. */
export class FactFiles extends Context.Service<
  FactFiles,
  {
    readonly put: (path: string, contents: string) => Effect.Effect<void, AnalyticsSinkError>
  }
>()("@tutor/api/queues/analytics/FactFiles") {}

/**
 * The default sink: newline-delimited JSON in R2, one file per day in the batch. A file is named after the facts in it,
 * so writing the same batch twice writes the same files. A redelivered fact can still land in a second file when the
 * queue batches it differently, so readers keep one row per `cohortId`, `eventId` and `seq`. Another sink, such as
 * Postgres, is another layer for the same port.
 */
export const analyticsSinkR2 = Layer.effect(
  AnalyticsSink,
  Effect.gen(function* () {
    const files = yield* FactFiles
    const digest = yield* Digest.Digest
    return {
      writeFacts: Effect.fn("AnalyticsSink.writeFacts")(function* (facts) {
        yield* Effect.forEach(
          Object.entries(Arr.groupBy(facts, dayOf)),
          ([day, onDay]) =>
            Effect.gen(function* () {
              const keys = onDay.map(factKey).sort().join("\n")
              const name = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(keys))
              const lines = onDay.map((fact) => `${encodeLine(fact)}\n`).join("")
              yield* files.put(`facts/day=${day}/${name}.ndjson`, lines)
            }),
          { concurrency: 1, discard: true }
        )
      })
    }
  })
)

/** Writes a batch of facts. If the sink fails, the whole batch comes back, and writing it again is harmless. */
export const AnalyticsConsumer = Effect.fn("AnalyticsConsumer")(function* (messages: Stream.Stream<QueueMessage>) {
  const batch = yield* decodeBatch(AnalyticsFact, messages)
  const facts = Arr.dedupeWith(
    batch.map(({ value }) => value),
    (a, b) => factKey(a) === factKey(b)
  )
  if (facts.length > 0) yield* (yield* AnalyticsSink).writeFacts(facts)
})
