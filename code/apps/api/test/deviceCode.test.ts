import { afterAll, describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { DEVICE_GRANT_TYPE, DeviceCodeRoutes } from "../src/auth/deviceCode.ts"
import { GlobalDatabase, learnerOf } from "../src/auth/d1Session.ts"
import { OAuthPlatform } from "../src/auth/oauthServer.ts"
import { TokenVerifierLive } from "../src/auth/tokenKeys.ts"
import { KvTable, tableBackend } from "../src/oauthStore.ts"
import { EdgeLimiter, Learners, type User, WebAccounts } from "../src/services.ts"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import * as D1Client from "@effect/sql-d1/D1Client"
import { ConfigTest, CryptoTest, directoryD1, ORIGIN } from "./support/harness.ts"
import { learnerObjects } from "./support/learners.ts"
import { nodeSql } from "./support/nodeSql.ts"

const NOW = Date.UTC(2026, 11, 19, 12)
const decodeBody = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))
const ada: User = { id: "user_ada", email: "ada@example.com" }
const objects = learnerObjects(() => {})
afterAll(() => objects.dispose())

/** The device routes over a fresh directory and OAuth store, signed in as Ada by `test_session=ada`. */
const services = () => {
  const { d1 } = directoryD1()
  // Nothing here keeps a request alive past its answer.
  const execution = Effect.die("unused")
  return Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(OAuthPlatform, { kv: tableBackend(new KvTable(nodeSql())), execution }),
    Layer.succeed(EdgeLimiter, { allow: () => Effect.succeed(true), allowMail: () => Effect.succeed(true) }),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => objects.object(learnerId),
      live: () => Effect.succeed(HttpServerResponse.empty())
    }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        headers.cookie === "test_session=ada" ? Option.some(ada) : Option.none()
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.empty())
    }),
    TokenVerifierLive,
    HttpServer.layerServices,
    AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 })))
  ).pipe(Layer.provideMerge(ConfigTest()), Layer.provideMerge(CryptoTest))
}

const call = (path: string, init: RequestInit) =>
  Effect.gen(function* () {
    const handler = yield* HttpRouter.toHttpEffect(DeviceCodeRoutes)
    const request = HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
    const response = HttpServerResponse.toWeb(
      yield* handler.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, request))
    )
    const body = decodeBody(yield* Effect.promise(() => response.json()))
    return { status: response.status, body }
  }).pipe(Effect.scoped)

/** A field of a JSON answer that should be text. */
const text = (body: Readonly<Record<string, unknown>>, field: string) => {
  const value = body[field]
  return typeof value === "string" ? value : ""
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString()
})
const fromPage = (body: unknown, cookie = "test_session=ada"): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", origin: ORIGIN, "sec-fetch-site": "same-origin", cookie },
  body: JSON.stringify(body)
})
const poll = (deviceCode: string) =>
  call("/oauth/device/token", form({ grant_type: DEVICE_GRANT_TYPE, device_code: deviceCode }))

describe("the device authorization grant", () => {
  it.effect("hands the device a token once the learner enters its code, and only once", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const started = yield* call("/oauth/device/code", form({ client_id: "tutor-cli" }))
      expect(started.status).toBe(200)
      expect(started.body).toMatchObject({
        user_code: expect.stringMatching(/^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/),
        verification_uri: "https://tutor-dev.tutor.test/device",
        expires_in: 600,
        interval: 5
      })
      const [deviceCode, userCode] = [text(started.body, "device_code"), text(started.body, "user_code")]
      expect(started.body.verification_uri_complete).toBe(
        `https://tutor-dev.tutor.test/device?code=${userCode.replace("-", "")}`
      )

      expect(yield* poll(deviceCode)).toEqual({ status: 400, body: { error: "authorization_pending" } })
      expect(yield* poll(deviceCode)).toEqual({ status: 400, body: { error: "slow_down", interval: 10 } })

      expect((yield* call("/oauth/device/approve", fromPage({ user_code: userCode }, ""))).status).toBe(401)
      const crossSite = {
        ...fromPage({ user_code: userCode }),
        headers: { "sec-fetch-site": "cross-site", cookie: "test_session=ada" }
      }
      expect((yield* call("/oauth/device/approve", crossSite)).status).toBe(403)
      const asForm = {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: ORIGIN,
          "sec-fetch-site": "same-origin",
          cookie: "test_session=ada"
        },
        body: new URLSearchParams({ user_code: userCode }).toString()
      }
      expect((yield* call("/oauth/device/approve", asForm)).status).toBe(415)
      expect(yield* call("/oauth/device/approve", fromPage({ user_code: "BBBB-BBBB" }))).toMatchObject({
        status: 404,
        body: { error: "invalid_user_code" }
      })
      // People type it however they like: lower case, no dash, spaces.
      const typed = ` ${userCode.toLowerCase().replace("-", " ")} `
      expect(yield* call("/oauth/device/approve", fromPage({ user_code: typed }))).toEqual({
        status: 200,
        body: { approved: true }
      })

      yield* TestClock.adjust("11 seconds")
      const granted = yield* poll(deviceCode)
      expect(granted).toMatchObject({
        status: 200,
        body: { access_token: expect.stringMatching(/^stp_/), token_type: "Bearer", scope: "tutor:read tutor:write" }
      })
      expect(yield* poll(deviceCode)).toEqual({ status: 400, body: { error: "expired_token" } })

      const { learnerId } = yield* learnerOf(ada)
      const learner = objects.object(learnerId)
      const held = yield* learner.authenticate({ token: text(granted.body, "access_token") })
      expect(Option.map(held, ({ agent, name, scopes }) => ({ agent, name, scopes }))).toEqual(
        Option.some({ agent: "other", name: "Device sign-in", scopes: ["tutor:read", "tutor:write"] })
      )
    }).pipe(Effect.provide(services()))
  )

  it.effect("lets a code lapse after ten minutes, and refuses any other grant", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const { body: started } = yield* call("/oauth/device/code", form({}))
      const body = { device_code: text(started, "device_code"), user_code: text(started, "user_code") }
      yield* TestClock.adjust("601 seconds")
      expect(yield* poll(body.device_code)).toEqual({ status: 400, body: { error: "expired_token" } })
      expect(yield* call("/oauth/device/approve", fromPage({ user_code: body.user_code }))).toMatchObject({
        status: 404
      })
      const other = yield* call(
        "/oauth/device/token",
        form({ grant_type: "authorization_code", device_code: body.device_code })
      )
      expect(other).toEqual({ status: 400, body: { error: "unsupported_grant_type" } })
      expect(yield* poll("never-issued")).toEqual({ status: 400, body: { error: "expired_token" } })
    }).pipe(Effect.provide(services()))
  )
})
