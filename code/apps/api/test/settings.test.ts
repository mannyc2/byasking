import { afterAll, describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Layer, ManagedRuntime, Option, Redacted, Schema } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import * as D1Client from "@effect/sql-d1/D1Client"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import type { LearnerId } from "@tutor/domain"
import {
  AlarmClock,
  AnalyticsKey,
  learnerClient,
  LearnerObject,
  learnerServices,
  LiveHub,
  OutboxDispatcher
} from "@tutor/learner-store"
import { LearnerDbMemory } from "@tutor/learner-store/db/memory"
import { accountClient } from "@tutor/learner-store/ports"
import { SecretsKey } from "@tutor/learner-store/repos/secrets"
import { ReviewScheduler } from "@tutor/scheduler"
import { GlobalDatabase, learnerOf } from "../src/auth/d1Session.ts"
import { StepUpGuard, WebSessions } from "../src/auth/stepUp.ts"
import { TokenVerifierLive } from "../src/auth/tokenKeys.ts"
import { LearnerAccounts } from "../src/background/deleteAccount.ts"
import { SettingsRoutes } from "../src/http/settingsRoutes.ts"
import { UnsubscribeTokens } from "../src/mail.ts"
import { Learners, type User, WebAccounts } from "../src/services.ts"
import { ConfigTest, CryptoTest, directoryD1, ORIGIN } from "./support/harness.ts"

const NOW = Date.UTC(2026, 11, 19, 12)
const ada: User = { id: "user_ada", email: "ada@example.com" }
const KEY = `sk-ant-api03-${"k".repeat(80)}TAIL`

/** One learner's real object over in-memory SQLite, with a key to seal their secrets under. */
const wake = (learnerId: LearnerId) =>
  ManagedRuntime.make(
    LearnerObject.layer(learnerId).pipe(
      Layer.provide(learnerServices),
      Layer.provide([
        AnalyticsKey.layer(Redacted.make("analytics-test-key")).pipe(
          Layer.provide(Mac.layerWebCrypto),
          Layer.provide(SecureRandom.layerWebCrypto)
        ),
        ReviewScheduler.ladder,
        LearnerDbMemory,
        SecretsKey.layer(Redacted.make("settings-test key-encryption key"))
      ]),
      Layer.provide(LiveHub.layer(Effect.succeed([]))),
      Layer.provide(Layer.succeed(AlarmClock, { set: () => Effect.void })),
      Layer.provide(Layer.succeed(OutboxDispatcher, { send: () => Effect.void })),
      Layer.orDie
    )
  )
const awake = new Map<LearnerId, ReturnType<typeof wake>>()
afterAll(() => Promise.all(Array.from(awake.values(), (runtime) => runtime.dispose())))
/** Calls the learner's object through JSON, as a Durable Object stub does. */
const send = (learnerId: LearnerId) => (method: string, wire: unknown) =>
  Effect.promise(() => {
    const runtime = awake.get(learnerId) ?? wake(learnerId)
    awake.set(learnerId, runtime)
    return runtime.runPromise(
      LearnerObject.use((o) => o.call(method, JSON.parse(JSON.stringify(wire)))).pipe(
        Effect.map((r) => JSON.parse(JSON.stringify(r)))
      )
    )
  })

/** Signed in as Ada by `test_session=ada`; `fresh=1` says the sign-in was a moment ago, and otherwise an hour ago. */
const services = () => {
  const { d1 } = directoryD1()
  return Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => learnerClient(send(learnerId)),
      live: () => Effect.succeed(HttpServerResponse.empty())
    }),
    Layer.succeed(LearnerAccounts, { object: ({ learnerId }) => accountClient(send(learnerId)) }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        (headers.cookie ?? "").includes("test_session=ada") ? Option.some(ada) : Option.none()
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.empty())
    }),
    StepUpGuard.layer.pipe(
      Layer.provide(
        Layer.succeed(WebSessions, {
          startedAt: Effect.gen(function* () {
            const { headers } = yield* HttpServerRequest.HttpServerRequest
            const now = yield* DateTime.now
            const fresh = (headers.cookie ?? "").includes("fresh=1")
            return Option.some(fresh ? now : DateTime.subtract(now, { hours: 1 }))
          })
        })
      )
    ),
    UnsubscribeTokens.layer(Redacted.make("unsubscribe-test-secret")),
    TokenVerifierLive,
    HttpServer.layerServices,
    AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 })))
  ).pipe(Layer.provideMerge(ConfigTest()), Layer.provideMerge(CryptoTest))
}

const decodeBody = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))

const call = (method: string, path: string, options: { body?: unknown; cookie?: string; site?: string } = {}) =>
  Effect.gen(function* () {
    const handler = yield* HttpRouter.toHttpEffect(SettingsRoutes)
    const headers = new Headers({
      origin: ORIGIN,
      "sec-fetch-site": options.site ?? "same-origin",
      cookie: options.cookie ?? "test_session=ada"
    })
    if (options.body !== undefined) headers.set("content-type", "application/json")
    const init =
      options.body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(options.body) }
    const request = HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
    const response = HttpServerResponse.toWeb(
      yield* handler.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, request))
    )
    const raw = yield* Effect.promise(() => response.text())
    const json = response.headers.get("content-type")?.includes("json") === true
    return { status: response.status, raw, body: json ? decodeBody(JSON.parse(raw)) : {} }
  }).pipe(Effect.scoped)
const fresh = "test_session=ada; fresh=1"

describe("the settings page's calls", () => {
  it.effect("read and change the learner's preferences, from their own pages only", () =>
    Effect.gen(function* () {
      expect((yield* call("GET", "/api/settings", { cookie: "" })).status).toBe(401)
      expect((yield* call("GET", "/api/settings", { site: "cross-site" })).status).toBe(403)
      expect((yield* call("GET", "/api/settings")).body).toEqual({
        timeZone: "UTC",
        nudgesEnabled: false,
        nudgeTime: "08:30",
        appearance: { theme: "light", motion: "device", pace: null }
      })
      const patch = { timeZone: "Europe/Paris", nudgesEnabled: true, appearance: { motion: "reduce" } }
      expect((yield* call("PATCH", "/api/settings", { body: patch })).body).toMatchObject({
        timeZone: "Europe/Paris",
        nudgesEnabled: true,
        appearance: { theme: "light", motion: "reduce", pace: null }
      })
      expect((yield* call("PATCH", "/api/settings", { body: { nudgeTime: "25:00" } })).status).toBe(422)
      expect(yield* call("PATCH", "/api/settings", { body: { timeZone: "Mars/Olympus" } })).toMatchObject({
        status: 422,
        body: { error: "invalid_settings" }
      })
    }).pipe(Effect.provide(services()))
  )

  it.effect("mint a personal token after a fresh sign-in, show it once, list it without it, and revoke it", () =>
    Effect.gen(function* () {
      const asked = { name: "My laptop", agent: "claude_code", scopes: ["tutor:read"] }
      expect(yield* call("POST", "/api/tokens", { body: asked })).toMatchObject({
        status: 403,
        body: { error: "step_up_required", reason: "token", maxAgeSeconds: 600 }
      })
      expect((yield* call("POST", "/api/tokens", { body: { name: "" }, cookie: fresh })).status).toBe(422)
      expect(
        (yield* call("POST", "/api/tokens", { body: { name: "x", scopes: ["tutor:manage"] }, cookie: fresh })).status
      ).toBe(422)
      const minted = yield* call("POST", "/api/tokens", { body: asked, cookie: fresh })
      expect(minted).toMatchObject({
        status: 201,
        body: { name: "My laptop", agent: "claude_code", scopes: ["tutor:read"] }
      })
      const token = String(minted.body.token)
      expect(token).toMatch(/^stp_/)
      expect(minted.body.lastFour).toBe(token.slice(-4))
      expect(typeof minted.body.expiresAt).toBe("string")

      const listed = yield* call("GET", "/api/tokens")
      expect(listed.raw).not.toContain(token)
      expect(listed.body.tokens).toEqual([
        expect.objectContaining({ tokenId: minted.body.tokenId, lastFour: token.slice(-4) })
      ])
      expect((yield* call("DELETE", `/api/tokens/${String(minted.body.tokenId)}`)).status).toBe(204)
      expect((yield* call("DELETE", `/api/tokens/${String(minted.body.tokenId)}`)).status).toBe(404)
      expect((yield* call("GET", "/api/tokens")).body.tokens).toEqual([])
    }).pipe(Effect.provide(services()))
  )

  it.effect("keep the learner's Anthropic key sealed, and never answer with any of it", () =>
    Effect.gen(function* () {
      expect((yield* call("GET", "/api/keys/anthropic")).body).toEqual({
        configured: false,
        lastFour: null,
        updatedAt: null
      })
      expect((yield* call("PUT", "/api/keys/anthropic", { body: { key: KEY } })).status).toBe(403)
      const wrong = `sk-proj-${"z".repeat(40)}`
      const refused = yield* call("PUT", "/api/keys/anthropic", { body: { key: wrong }, cookie: fresh })
      expect(refused).toMatchObject({ status: 422, body: { error: "invalid_key" } })
      expect(refused.raw).not.toContain("zzzz")
      const saved = yield* call("PUT", "/api/keys/anthropic", { body: { key: KEY }, cookie: fresh })
      expect(saved).toMatchObject({ status: 200, body: { configured: true, lastFour: "TAIL" } })
      const status = yield* call("GET", "/api/keys/anthropic")
      expect(status.body).toEqual(saved.body)
      for (const { raw } of [saved, status]) expect(raw).not.toContain("sk-ant")
      expect((yield* call("DELETE", "/api/keys/anthropic")).status).toBe(204)
      expect((yield* call("GET", "/api/keys/anthropic")).body).toMatchObject({ configured: false })
    }).pipe(Effect.provide(services()))
  )

  it.effect("delete the account after a fresh sign-in, with seven days to undo it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      expect((yield* call("GET", "/api/account/status")).body).toEqual({ status: "active", deleteAfter: null })
      expect(yield* call("POST", "/api/account/delete")).toMatchObject({ status: 403, body: { reason: "delete" } })
      const deleting = yield* call("POST", "/api/account/delete", { cookie: fresh })
      const lastDay = DateTime.formatIso(DateTime.makeUnsafe(NOW + Duration.toMillis(Duration.days(7))))
      expect(deleting.body).toEqual({ status: "deleting", deleteAfter: lastDay })
      expect((yield* call("GET", "/api/account/status")).body).toEqual(deleting.body)
      expect((yield* call("POST", "/api/account/delete/undo")).body).toEqual({ status: "active", deleteAfter: null })
    }).pipe(Effect.provide(services()))
  )

  it.effect("turn reminders off from the link in one, with no sign-in, and nothing else", () =>
    Effect.gen(function* () {
      yield* call("PATCH", "/api/settings", { body: { nudgesEnabled: true } })
      const { learnerId } = yield* learnerOf(ada)
      const token = yield* (yield* UnsubscribeTokens).sign(learnerId)
      const forged = yield* call("GET", `/api/unsubscribe?token=${token}x`, { cookie: "", site: "none" })
      expect(forged.status).toBe(400)
      expect((yield* call("GET", "/api/settings")).body.nudgesEnabled).toBe(true)
      const clicked = yield* call("POST", `/api/unsubscribe?token=${encodeURIComponent(token)}`, {
        cookie: "",
        site: "cross-site"
      })
      expect(clicked.status).toBe(200)
      expect(clicked.raw).toContain("Reminders are off")
      expect((yield* call("GET", "/api/settings")).body).toMatchObject({ nudgesEnabled: false, timeZone: "UTC" })
    }).pipe(Effect.provide(services()))
  )
})
