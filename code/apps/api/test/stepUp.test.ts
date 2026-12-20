import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Layer, Option, Ref } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { STEP_UP_MAX_AGE, StepUpGuard, StepUpRequired, WebSessions, withStepUp } from "../src/auth/stepUp.ts"

const NOW = Date.UTC(2026, 11, 19, 12)

/** A browser whose sign-in began `started`, or that isn't signed in at all. */
const signedInAt = (started: Ref.Ref<Option.Option<DateTime.Utc>>) =>
  StepUpGuard.layer.pipe(Layer.provide(Layer.succeed(WebSessions, { startedAt: Ref.get(started) })))

const request = HttpServerRequest.fromWeb(new Request("https://tutor-dev.tutor.test/api/tokens", { method: "POST" }))

const bodyOf = (response: HttpServerResponse.HttpServerResponse) =>
  response.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(response.body.body)) : null

describe("the step-up guard", () => {
  it.effect("lets through a sign-in from the last ten minutes, and nothing older, later or missing", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const started = yield* Ref.make(Option.some(DateTime.makeUnsafe(NOW - Duration.toMillis(STEP_UP_MAX_AGE))))
      const check = Effect.flatMap(StepUpGuard, (guard) => guard.require("token")).pipe(
        Effect.provide(signedInAt(started)),
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.result
      )
      expect((yield* check)._tag).toBe("Success")
      for (const at of [
        Option.some(NOW - Duration.toMillis(STEP_UP_MAX_AGE) - 1),
        Option.some(NOW + 1),
        Option.none()
      ]) {
        yield* Ref.set(started, Option.map(at, DateTime.makeUnsafe))
        const refused = yield* check
        expect(refused._tag === "Failure" && refused.failure).toBeInstanceOf(StepUpRequired)
      }
    })
  )

  it.effect("answers 403 step_up_required with how fresh, and runs nothing behind it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const started = yield* Ref.make(Option.some(DateTime.makeUnsafe(NOW - Duration.toMillis(Duration.hours(1)))))
      const ran = yield* Ref.make(0)
      const answer = Effect.as(
        Ref.update(ran, (n) => n + 1),
        HttpServerResponse.text("minted")
      )
      const guarded = withStepUp("delete")(answer).pipe(
        Effect.provide(signedInAt(started)),
        Effect.provideService(HttpServerRequest.HttpServerRequest, request)
      )
      const refused = yield* guarded
      expect(refused.status).toBe(403)
      expect(bodyOf(refused)).toEqual({ error: "step_up_required", reason: "delete", maxAgeSeconds: 600 })
      expect(refused.headers["cache-control"]).toBe("no-store")
      expect(yield* Ref.get(ran)).toBe(0)

      yield* Ref.set(started, Option.some(DateTime.makeUnsafe(NOW - 1000)))
      expect((yield* guarded).status).toBe(200)
      expect(yield* Ref.get(ran)).toBe(1)
    })
  )
})

describe("web sessions from Better Auth", () => {
  const startedWith = (found: Effect.Effect<{ readonly session: { readonly createdAt: unknown } } | null, string>) =>
    WebSessions.fromSession(() => found).startedAt.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, request)
    )

  it.effect("take the session's creation as the sign-in, and anything unreadable as none", () =>
    Effect.gen(function* () {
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
  )
})
