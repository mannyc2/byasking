import { describe, expect } from "@effect/vitest"
import { DateTime, Duration, Effect, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"
import { STEP_UP_MAX_AGE, StepUpRequired } from "@tutor/core"
import { requireRecent, WebSessions } from "../src/auth/stepUp.ts"
import { test } from "../../../packages/domain/test/effectTest.ts"

const NOW = Date.UTC(2026, 11, 19, 12)
const request = HttpServerRequest.fromWeb(new Request("https://tutor-dev.tutor.test/api/tokens", { method: "POST" }))

describe("requireRecent", () => {
  test("lets through a sign-in from the last ten minutes, and nothing older, later or missing", function* () {
    yield* TestClock.setTime(NOW)
    const check = (at: Option.Option<number>) =>
      requireRecent(Option.map(at, DateTime.makeUnsafe), "token").pipe(Effect.result)
    const oldest = NOW - Duration.toMillis(STEP_UP_MAX_AGE)
    for (const at of [NOW, oldest]) expect((yield* check(Option.some(at)))._tag).toBe("Success")
    for (const at of [Option.some(oldest - 1), Option.some(NOW + 1), Option.none()]) {
      const refused = yield* check(at)
      expect(refused._tag === "Failure" && refused.failure).toEqual(
        new StepUpRequired({ reason: "token", maxAgeSeconds: 600 })
      )
    }
  })
})

describe("web sessions from Better Auth", () => {
  const startedWith = (found: Effect.Effect<{ readonly session: { readonly createdAt: unknown } } | null, string>) =>
    WebSessions.fromSession(() => found).startedAt.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, request)
    )

  test("take the session's creation as the sign-in, and anything unreadable as none", function* () {
    const at = DateTime.makeUnsafe(NOW)
    expect(yield* startedWith(Effect.succeed({ session: { createdAt: DateTime.toDateUtc(at) } }))).toEqual(
      Option.some(at)
    )
    expect(yield* startedWith(Effect.succeed({ session: { createdAt: DateTime.formatIso(at) } }))).toEqual(
      Option.some(at)
    )
    for (const found of [
      Effect.succeed(null),
      Effect.succeed({ session: { createdAt: 42 } }),
      Effect.succeed({ session: { createdAt: "not a time" } }),
      Effect.fail("database unavailable")
    ]) {
      expect(yield* startedWith(found)).toEqual(Option.none())
    }
  })
})
