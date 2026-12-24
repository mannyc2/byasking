import { describe, expect } from "@effect/vitest"
import { DateTime, Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { STEP_UP_MAX_AGE, StepUpRequired } from "@tutor/core"
import { requireRecent } from "../src/auth/stepUp.ts"
import { test } from "../../../packages/domain/test/effectTest.ts"

const NOW = Date.UTC(2026, 11, 19, 12)

describe("requireRecent", () => {
  test("lets through a sign-in from the last ten minutes, and nothing older or later", function* () {
    yield* TestClock.setTime(NOW)
    const check = (at: number) => requireRecent(DateTime.makeUnsafe(at), "token").pipe(Effect.result)
    const oldest = NOW - Duration.toMillis(STEP_UP_MAX_AGE)
    for (const at of [NOW, oldest]) expect((yield* check(at))._tag).toBe("Success")
    for (const at of [oldest - 1, NOW + 1]) {
      const refused = yield* check(at)
      expect(refused._tag === "Failure" && refused.failure).toEqual(
        new StepUpRequired({ reason: "token", maxAgeSeconds: 600 })
      )
    }
  })
})
