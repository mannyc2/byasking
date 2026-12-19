import { Array as Arr, Context, DateTime, Effect, Layer, Schema, type Stream } from "effect"
import { Digest } from "effect/crypto"
import { AnalyticsFact, AnalyticsSink, AnalyticsSinkError } from "../v3Bridge.ts"
import { decodeBatch, type QueueMessage } from "./messages.ts"

const encodeLine = Schema.encodeSync(Schema.fromJsonString(AnalyticsFact))
/** One event can give facts of several kinds, but only one of each. */
const factKey = (fact: AnalyticsFact) => `${fact._tag}:${fact.eventId}`
const dayOf = (fact: AnalyticsFact) => DateTime.formatIsoDateUtc(fact.occurredAt)

/** Where fact files go: the analytics bucket. */
export class FactFiles extends Context.Service<FactFiles, {
  readonly put: (path: string, contents: string) => Effect.Effect<void, unknown>
}>()("tutor/api/FactFiles") {}

/**
 * The default sink: newline-delimited JSON in R2, one file per day in the batch. A file is named after the facts in it,
 * so writing the same batch twice writes the same files. A redelivered fact can still land in a second file when the
 * queue batches it differently, so readers keep one row per `_tag` and `eventId`. Another sink, such as Postgres, is
 * another layer for the same port.
 */
export const analyticsSinkR2 = Layer.effect(
  AnalyticsSink,
  Effect.gen(function*() {
    const files = yield* FactFiles
    const digest = yield* Digest.Digest
    return {
      writeFacts: Effect.fn("AnalyticsSink.writeFacts")(function*(facts) {
        yield* Effect.forEach(Object.entries(Arr.groupBy(facts, dayOf)), ([day, onDay]) =>
          Effect.gen(function*() {
            const keys = onDay.map(factKey).sort().join("\n")
            const name = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(keys))
            const lines = onDay.map((fact) => `${encodeLine(fact)}\n`).join("")
            yield* files.put(`facts/day=${day}/${name}.ndjson`, lines)
          }), { discard: true })
      }, Effect.mapError((cause) => new AnalyticsSinkError({ cause })))
    }
  })
)

/** Writes a batch of facts. If the sink fails, the whole batch comes back, and writing it again is harmless. */
export const AnalyticsConsumer = Effect.fn("AnalyticsConsumer")(function*(messages: Stream.Stream<QueueMessage>) {
  const batch = yield* decodeBatch(AnalyticsFact, messages)
  const facts = Arr.dedupeWith(batch.map(({ value }) => value), (a, b) => factKey(a) === factKey(b))
  if (facts.length > 0) yield* (yield* AnalyticsSink).writeFacts(facts)
})
