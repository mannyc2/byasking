import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, ErrorReporter, Schema } from "effect"
import * as Domain from "../src/index.ts"
import { uuid } from "./fixtures.ts"

const errors = [
  Domain.UnknownSkill,
  Domain.UnknownCourse,
  Domain.UnknownCheck,
  Domain.LevelChangeNotEarned,
  Domain.StaleLevel,
  Domain.VersionConflict,
  Domain.IdempotencyConflict,
  Domain.TextRejected,
  Domain.RateLimited,
  Domain.QuotaExceeded,
  Domain.SessionClosed,
  Domain.CoursePinned,
  Domain.InvalidSkillMap,
  Domain.UnknownJob,
  Domain.InvalidJobState,
  Domain.ElicitationUnsupported,
  Domain.WriteRefused
] as const

describe("domain errors", () => {
  it.prop(
    "say what, why and the fix, and are never reported as faults",
    [Arbitrary.schema(Schema.Union(errors))],
    ([error]) => {
      expect(error.message).toMatch(/^[^]+\. [^]+\. Fix: [^]+\.$/)
      expect(error[ErrorReporter.ignore]).toBe(true)
    }
  )

  it.effect("a refused write unwraps to its reason", () =>
    Effect.gen(function* () {
      const reason = new Domain.IdempotencyConflict({ key: uuid(1) })
      const error = yield* Effect.fail(new Domain.WriteRefused({ reason })).pipe(
        Effect.unwrapReason("WriteRefused"),
        Effect.flip
      )
      expect(error).toBe(reason)
    })
  )
})
