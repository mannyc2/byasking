import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { AnalyticsSinkError } from "@tutor/core"
import { analyticsSinkR2, AnalyticsConsumer, FactFiles } from "../src/queues/analytics.ts"
import { CryptoLive } from "../src/testing/bindings.ts"
import { batchOf } from "./support/queue.ts"

const fact = (n: number, day = "2026-12-18", fields: Record<string, unknown> = {}) => ({
  _tag: "SessionStarted",
  eventId: `01890a5d-ac96-774b-bcce-${n.toString().padStart(12, "0")}`,
  seq: n,
  cohortId: "c".repeat(22),
  occurredAt: Date.parse(`${day}T10:00:00.000Z`),
  ...fields
})

const setup = (fail = false) => {
  const files = new Map<string, string>()
  const layer = analyticsSinkR2.pipe(
    Layer.provide(CryptoLive),
    Layer.provide(
      Layer.succeed(FactFiles, {
        put: (path, contents) =>
          fail
            ? Effect.fail(new AnalyticsSinkError({ cause: "R2 is down" }))
            : Effect.sync(() => void files.set(path, contents))
      })
    )
  )
  const rows = () => [...files.values()].flatMap((text) => text.trimEnd().split("\n")).map((line) => JSON.parse(line))
  return { files, layer, rows }
}

describe("AnalyticsConsumer", () => {
  it.effect("writes one file of JSON lines per day, and the same batch again writes the same files", () => {
    const { files, layer, rows } = setup()
    return Effect.gen(function* () {
      const bodies = [fact(1), fact(2, "2026-12-19"), fact(3, "2026-12-19")]
      yield* AnalyticsConsumer(batchOf(bodies).stream)
      const once = new Map(files)
      expect([...once.keys()].sort()).toEqual([
        expect.stringMatching(/^facts\/day=2026-12-18\/[0-9a-f]{64}\.ndjson$/),
        expect.stringMatching(/^facts\/day=2026-12-19\/[0-9a-f]{64}\.ndjson$/)
      ])
      expect(rows()).toEqual(bodies)
      yield* AnalyticsConsumer(batchOf(bodies.toReversed()).stream)
      expect([...files.keys()]).toEqual([...once.keys()])
      expect(rows()).toHaveLength(3)
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps one row for a fact delivered twice in a batch, and every fact one write gave", () => {
    const { layer, rows } = setup()
    return Effect.gen(function* () {
      yield* AnalyticsConsumer(batchOf([fact(1), fact(1), fact(1, undefined, { _tag: "CheckVoided", seq: 2 })]).stream)
      expect(rows().map((row) => row._tag)).toEqual(["SessionStarted", "CheckVoided"])
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps both facts when two learners used the same event id", () => {
    const { files, layer, rows } = setup()
    return Effect.gen(function* () {
      const other = fact(1, undefined, { cohortId: "d".repeat(22) })
      yield* AnalyticsConsumer(batchOf([fact(1), other]).stream)
      expect(rows()).toHaveLength(2)
      // Alone in a batch each, they go to different files, so neither overwrites the other.
      files.clear()
      yield* AnalyticsConsumer(batchOf([fact(1)]).stream)
      yield* AnalyticsConsumer(batchOf([other]).stream)
      expect(files.size).toBe(2)
    }).pipe(Effect.provide(layer))
  })

  it.effect("sends back only the message it can't read", () => {
    const { layer, rows } = setup()
    return Effect.gen(function* () {
      const { settled, stream } = batchOf([fact(1), { _tag: "Nonsense" }])
      yield* AnalyticsConsumer(stream)
      expect(settled).toEqual({ m2: "retry" })
      expect(rows()).toHaveLength(1)
    }).pipe(Effect.provide(layer))
  })

  it.effect("fails the batch when the sink is down, so the queue brings it back", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(AnalyticsConsumer(batchOf([fact(1)]).stream))
      expect(error._tag).toBe("AnalyticsSinkError")
    }).pipe(Effect.provide(setup(true).layer))
  )
})
