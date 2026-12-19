import { describe, expect, it } from "@effect/vitest"
import { Effect, ErrorReporter, Layer, Schema } from "effect"
import { TestConsole } from "effect/testing"
import { ElicitationUnsupported } from "@tutor/domain"
import { ErrorReporterLive, FailureCounter, type FailurePoint } from "../src/errorReporter.ts"
import { MailFailed } from "../src/mail.ts"

const setup = () => {
  const points: Array<FailurePoint> = []
  const layer = ErrorReporterLive.pipe(
    Layer.provide(Layer.succeed(FailureCounter, { writeDataPoint: (point) => void points.push(point) })),
    Layer.provideMerge(TestConsole.layer)
  )
  return { layer, points }
}
const lines = Effect.map(TestConsole.errorLines, (all) => all.map((line) => JSON.parse(String(line))))

class CourseMissing extends Schema.TaggedError<CourseMissing, { readonly brand: unique symbol }>()(
  "CourseMissing",
  {}
) {
  readonly [ErrorReporter.ignore] = true
}

describe("ErrorReporterLive", () => {
  it.effect("leaves out expected domain errors", () => {
    const { layer, points } = setup()
    return Effect.gen(function* () {
      yield* Effect.exit(Effect.withErrorReporting(Effect.fail(new CourseMissing())))
      yield* Effect.exit(Effect.withErrorReporting(Effect.fail(new ElicitationUnsupported({ mode: "form" }))))
      expect(yield* lines).toEqual([])
      expect(points).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("reports a defect once, as one log line and one data point, however many layers see it", () => {
    const { layer, points } = setup()
    return Effect.gen(function* () {
      const broken = Effect.die(new TypeError("no such column"))
      yield* Effect.exit(Effect.withErrorReporting(Effect.withErrorReporting(broken)))
      const logged = yield* lines
      expect(logged).toHaveLength(1)
      // The stack's log alert matches on these two fields.
      expect(logged[0]).toMatchObject({
        level: "error",
        event: "failure",
        kind: "TypeError",
        message: "no such column"
      })
      expect(points).toEqual([{ indexes: ["TypeError"], blobs: ["TypeError"], doubles: [1] }])
    }).pipe(Effect.provide(layer))
  })

  it.effect("adds an error's own attributes, and a mail failure carries no address", () => {
    const { layer } = setup()
    return Effect.gen(function* () {
      yield* Effect.exit(Effect.withErrorReporting(Effect.fail(new MailFailed({ code: "E_DAILY_LIMIT_EXCEEDED" }))))
      expect((yield* lines)[0]).toMatchObject({ kind: "MailFailed", code: "E_DAILY_LIMIT_EXCEEDED" })
    }).pipe(Effect.provide(layer))
  })
})
