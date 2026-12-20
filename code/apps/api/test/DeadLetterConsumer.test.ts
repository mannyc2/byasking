import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestConsole } from "effect/testing"
import { FailureCounter, type FailurePoint } from "../src/errorReporter.ts"
import { DeadLetterConsumer } from "../src/queues/deadLetters.ts"
import { batchOf } from "./support/queue.ts"

describe("DeadLetterConsumer", () => {
  it.effect("reports each lost message to both alerts, without saying what was in it", () => {
    const points: Array<FailurePoint> = []
    const counter = Layer.succeed(FailureCounter, { writeDataPoint: (point) => void points.push(point) })
    return Effect.gen(function* () {
      const bodies = [{ learnerId: "lrn_ada", email: "ada@example.com" }, "not even an object"]
      yield* DeadLetterConsumer("NotificationsDeadLetters", batchOf(bodies).stream)
      const lines = (yield* TestConsole.errorLines).map(String)
      expect(lines.map((line) => JSON.parse(line))).toEqual(
        ["m1", "m2"].map((messageId) => ({
          level: "error",
          event: "failure",
          kind: "dead_letter",
          message: expect.any(String),
          queue: "NotificationsDeadLetters",
          messageId,
          attempts: 1
        }))
      )
      expect(lines.join()).not.toMatch(/ada|object/)
      const point = { indexes: ["dlq"], blobs: ["dlq", "NotificationsDeadLetters"], doubles: [1] }
      expect(points).toEqual([point, point])
    }).pipe(Effect.provide(Layer.merge(counter, TestConsole.layer)))
  })
})
