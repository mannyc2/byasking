import { afterAll, describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, ManagedRuntime, Option, Redacted } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import * as D1Client from "@effect/sql-d1/D1Client"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { BillingLive, signPayload, SpendGovernance, StripeConfig, verifyExport } from "@tutor/billing"
import { BillingDbMemory } from "@tutor/billing/db/memory"
import { StageStore } from "@tutor/core/ports/StageStore"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { CourseId, DiagramId, EventId, type LearnerId, SkillId } from "@tutor/domain"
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
import { accountClient, learnerPorts } from "@tutor/learner-store/ports"
import { SecretsKey } from "@tutor/learner-store/repos/secrets"
import { ReviewScheduler } from "@tutor/scheduler"
import { WebAppLive } from "../src/config.ts"
import { GlobalDatabase, learnerOf } from "../src/auth/d1Session.ts"
import { webPrincipal } from "../src/auth/middleware.ts"
import { StepUpGuard, WebSessions } from "../src/auth/stepUp.ts"
import { LearnerAccounts } from "../src/background/deleteAccount.ts"
import { BillingRoutes } from "../src/http/billingRoutes.ts"
import { LearnerDiagrams } from "../src/http/diagramRoutes.ts"
import { Stages } from "../src/http/stageRoutes.ts"
import { Learners, type User, WebAccounts } from "../src/services.ts"
import { ConfigTest, CryptoTest, directoryD1, fakeHttp, ORIGIN } from "./support/harness.ts"

/** 2026-12-20T12:00:00Z in seconds, as Stripe counts them. */
const NOON = 1_797_768_000
const users: Record<string, User> = {
  ada: { id: "user_ada", email: "ada@example.com" },
  bob: { id: "user_bob", email: "bob@example.com" }
}
const KEY = `sk-ant-api03-${"k".repeat(80)}TAIL`
const WEBHOOK_SECRET = Redacted.make("whsec_test_0123456789abcdef")
const stripeSettings = StripeConfig.with({
  secretKey: Redacted.make("sk_test_0123456789abcdef"),
  webhookSecret: WEBHOOK_SECRET,
  proPriceId: "price_pro"
})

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
        SecretsKey.layer(Redacted.make("billing-test key-encryption key"))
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
const sendTo = (learnerId: LearnerId) => (method: string, wire: unknown) =>
  Effect.promise(() => {
    const runtime = awake.get(learnerId) ?? wake(learnerId)
    awake.set(learnerId, runtime)
    return runtime.runPromise(
      LearnerObject.use((o) => o.call(method, JSON.parse(JSON.stringify(wire)))).pipe(
        Effect.map((r) => JSON.parse(JSON.stringify(r)))
      )
    )
  })

const logic = CourseId.make("logic")
const unused = () => Effect.die(new Error("the export only reads"))
const diagrams = DiagramStore.of({
  show: unused,
  patch: unused,
  recordAction: unused,
  get: () => Effect.succeedNone,
  listForCourse: (courseId) =>
    Effect.succeed([
      {
        diagramId: DiagramId.make("dg_1"),
        courseId,
        skillId: SkillId.make("tables"),
        revision: 1,
        updatedAt: DateTime.makeUnsafe(NOON * 1000),
        body: { version: 3 as const, type: "flowchart" as const, title: "AND", model: {}, outline: [] }
      }
    ])
})

const stripePage = () => Response.json({ url: "https://checkout.stripe.com/c/pay/cs_1" })

/** The billing routes over fakes: real learner objects, billing on node:sqlite, and a Stripe that answers `answer`. */
const services = (answer: () => Response = stripePage, stripe: Layer.Layer<StripeConfig> = stripeSettings) => {
  const { d1 } = directoryD1()
  const http = fakeHttp(answer)
  const userOf = (cookie: string | undefined) => users[/test_session=(\w+)/.exec(cookie ?? "")?.[1] ?? ""]
  const layer = Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => learnerClient(sendTo(learnerId)),
      live: () => Effect.succeed(HttpServerResponse.empty())
    }),
    Layer.succeed(LearnerAccounts, { object: ({ learnerId }) => accountClient(sendTo(learnerId)) }),
    Layer.succeed(LearnerDiagrams, { of: () => diagrams }),
    Layer.effect(
      Stages,
      Effect.map(StageStore, (stage) => ({ of: () => stage }))
    ).pipe(Layer.provide(StageStore.inMemory([]))),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        Option.fromNullishOr(userOf(headers.cookie))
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
    BillingLive.pipe(Layer.provide([BillingDbMemory, stripe, http.layer])),
    WebAppLive,
    HttpServer.layerServices,
    AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 })))
  ).pipe(Layer.provideMerge(ConfigTest()), Layer.provideMerge(CryptoTest))
  return { layer, asked: http.requests }
}

interface Options {
  readonly body?: unknown
  readonly raw?: string
  readonly cookie?: string
  readonly headers?: Record<string, string>
}
const sameSite = { origin: ORIGIN, "sec-fetch-site": "same-origin" }

const call = (method: string, path: string, options: Options = {}) =>
  Effect.gen(function* () {
    const handler = yield* HttpRouter.toHttpEffect(BillingRoutes)
    const headers = new Headers({ ...(options.headers ?? sameSite), cookie: options.cookie ?? "test_session=ada" })
    if (options.cookie === "") headers.delete("cookie")
    const body = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
    if (body !== undefined) headers.set("content-type", "application/json")
    const request = new Request(new URL(path, ORIGIN), { method, headers, ...(body === undefined ? {} : { body }) })
    const response = HttpServerResponse.toWeb(
      yield* handler.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(request))
      )
    )
    const raw = yield* Effect.promise(() => response.text())
    return { status: response.status, headers: response.headers, raw, body: raw === "" ? undefined : JSON.parse(raw) }
  }).pipe(Effect.scoped)

const fresh = "test_session=ada; fresh=1"
const atNoon = TestClock.setTime(NOON * 1000)
const idOf = (user: keyof typeof users) => Effect.map(learnerOf(users[user]!), ({ learnerId }) => learnerId)

/** Delivers an event the way Stripe does: signed, from nowhere in particular, with no cookie. */
const deliver = (event: object, signature?: string) =>
  Effect.gen(function* () {
    const raw = JSON.stringify(event)
    const signed = signature ?? (yield* signPayload(WEBHOOK_SECRET, NOON, new TextEncoder().encode(raw)))
    return yield* call("POST", "/api/billing/webhook", { raw, cookie: "", headers: { "stripe-signature": signed } })
  })
const paid = (learnerId: string, id = "evt_1", over: object = {}) => ({
  id,
  type: "customer.subscription.updated",
  created: NOON,
  data: {
    object: {
      id: "sub_1",
      customer: "cus_ada",
      status: "active",
      items: { data: [{ current_period_end: NOON + 86_400 }] },
      metadata: { learner_id: learnerId },
      ...over
    }
  }
})

const signedInCalls = [
  ["GET", "/api/billing/plan"],
  ["GET", "/api/billing/usage"],
  ["POST", "/api/billing/checkout"],
  ["POST", "/api/billing/portal"],
  ["POST", "/api/account/age-gate"],
  ["GET", "/api/account/export.json"]
] as const

describe("who may call", () => {
  it.effect("only the signed-in learner, from the tutor's own pages", () =>
    Effect.gen(function* () {
      for (const [method, path] of signedInCalls) {
        expect((yield* call(method, path, { cookie: "" })).status, path).toBe(401)
        const elsewhere = { origin: "https://evil.test", "sec-fetch-site": "cross-site" }
        const crossed = yield* call(method, path, { headers: elsewhere, cookie: fresh })
        expect(crossed, path).toMatchObject({ status: 403, body: { error: "cross_origin" } })
      }
      // A change that doesn't say where it came from is refused as well.
      for (const path of ["/api/billing/checkout", "/api/billing/portal", "/api/account/age-gate"]) {
        expect((yield* call("POST", path, { headers: {} })).status, path).toBe(403)
      }
    }).pipe(Effect.provide(services().layer))
  )
})

describe("GET /api/billing/plan", () => {
  it.effect("is free at first, and paid once Stripe says so", () =>
    Effect.gen(function* () {
      yield* atNoon
      const before = yield* call("GET", "/api/billing/plan")
      expect(before.status).toBe(200)
      expect(before.headers.get("cache-control")).toBe("no-store")
      expect(before.body).toMatchObject({ plan: "free", status: null, manageable: false, spend: { byoActive: false } })
      expect((yield* deliver(paid(yield* idOf("ada")))).body).toEqual({ received: true, result: "applied" })
      const after = yield* call("GET", "/api/billing/plan")
      expect(after.body).toMatchObject({
        plan: "pro",
        status: "active",
        currentPeriodEnd: "2026-12-21T12:00:00.000Z",
        period: { monthKey: "2026-12", endsAt: "2027-01-01T00:00:00.000Z" },
        spend: { usedMicroCents: 0, capMicroCents: 500_000_000, percentUsed: 0 }
      })
      expect(after.raw).not.toMatch(/cus_|sub_1/u)
      expect((yield* call("GET", "/api/billing/plan", { cookie: "test_session=bob" })).body.plan).toBe("free")
    }).pipe(Effect.provide(services().layer))
  )

  it.effect("says when the learner's own key runs the tutor, and shows none of it", () =>
    Effect.gen(function* () {
      const learnerId = yield* idOf("ada")
      yield* accountClient(sendTo(learnerId)).putSecret({ name: "anthropic_api_key", value: Redacted.make(KEY) })
      const { body, raw } = yield* call("GET", "/api/billing/plan")
      expect(body.spend.byoActive).toBe(true)
      expect(raw).not.toContain("TAIL")
    }).pipe(Effect.provide(services().layer))
  )
})

describe("GET /api/billing/usage", () => {
  it.effect("breaks the month down by what spent it", () =>
    Effect.gen(function* () {
      yield* atNoon
      const learnerId = yield* idOf("ada")
      yield* deliver(paid(learnerId))
      const spend = (source: "chat" | "grader" | "beat_writer", input: number) =>
        SpendGovernance.use((governance) =>
          governance.record({
            learnerId,
            payer: "platform",
            source,
            model: "claude-haiku-5-5",
            tokens: { input, output: 0 }
          })
        )
      yield* spend("chat", 3000)
      yield* spend("grader", 2000)
      yield* spend("beat_writer", 1000)
      const { body } = yield* call("GET", "/api/billing/usage")
      expect(body.sources).toEqual([
        { source: "chat", calls: 1, inputTokens: 3000, outputTokens: 0, microCents: 30_000 },
        { source: "grader", calls: 1, inputTokens: 2000, outputTokens: 0, microCents: 20_000 },
        { source: "beat_writer", calls: 1, inputTokens: 1000, outputTokens: 0, microCents: 10_000 },
        { source: "narration", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 }
      ])
      expect(body.spend.usedMicroCents).toBe(60_000)
    }).pipe(Effect.provide(services().layer))
  )
})

describe("POST /api/billing/checkout and /portal", () => {
  it.effect("sends the learner to Stripe and back to their settings", () => {
    const world = services()
    return Effect.gen(function* () {
      const learnerId = yield* idOf("ada")
      const { body, status } = yield* call("POST", "/api/billing/checkout")
      expect({ status, body }).toEqual({ status: 200, body: { url: "https://checkout.stripe.com/c/pay/cs_1" } })
      const form = new URLSearchParams(world.asked[0]?.body)
      expect(form.get("client_reference_id")).toBe(learnerId)
      expect(form.get("success_url")).toBe(`${ORIGIN}/settings?tab=key`)
      expect(world.asked[0]?.body).not.toContain("ada%40")
    }).pipe(Effect.provide(world.layer))
  })

  it.effect("never starts a second plan, and opens the portal only for a plan there is", () => {
    const world = services()
    return Effect.gen(function* () {
      yield* atNoon
      const nothing = yield* call("POST", "/api/billing/portal")
      expect(nothing).toMatchObject({ status: 409, body: { error: "NoSubscription" } })
      yield* deliver(paid(yield* idOf("ada")))
      expect(yield* call("POST", "/api/billing/checkout")).toMatchObject({
        status: 409,
        body: { error: "AlreadySubscribed" }
      })
      expect(world.asked).toEqual([])
      expect((yield* call("POST", "/api/billing/portal")).status).toBe(200)
      expect(new URLSearchParams(world.asked[0]?.body).get("customer")).toBe("cus_ada")
    }).pipe(Effect.provide(world.layer))
  })

  it.effect("doesn't sell to a child whose parent hasn't agreed", () => {
    const world = services()
    return Effect.gen(function* () {
      yield* atNoon
      yield* call("POST", "/api/account/age-gate", { body: { birthYear: 2016, birthMonth: 1, countryCode: "US" } })
      expect(yield* call("POST", "/api/billing/checkout")).toMatchObject({
        status: 403,
        body: { error: "parental_consent_required" }
      })
      expect(world.asked).toEqual([])
    }).pipe(Effect.provide(world.layer))
  })

  it.effect("says so when Stripe refuses or there is no Stripe, in our words and not theirs", () =>
    Effect.gen(function* () {
      const broken = services(() => Response.json({ error: { message: "No such price: price_pro" } }, { status: 400 }))
      const refused = yield* call("POST", "/api/billing/checkout").pipe(Effect.provide(broken.layer))
      expect(refused).toMatchObject({ status: 502, body: { error: "StripeFailed" } })
      expect(refused.raw).not.toContain("price_pro")
      const unsold = services(stripePage, StripeConfig.none)
      const none = yield* call("POST", "/api/billing/checkout").pipe(Effect.provide(unsold.layer))
      expect(none).toMatchObject({ status: 503, body: { error: "BillingUnavailable" } })
      expect(unsold.asked).toEqual([])
    })
  )
})

describe("POST /api/billing/webhook", () => {
  it.effect("needs no cookie but a true signature, and applies an event once", () =>
    Effect.gen(function* () {
      yield* atNoon
      const event = paid(yield* idOf("ada"))
      expect(yield* deliver(event, `t=${NOON},v1=${"00".repeat(32)}`)).toMatchObject({
        status: 400,
        body: { error: "WebhookRejected" }
      })
      expect((yield* call("POST", "/api/billing/webhook", { raw: "{}", cookie: "", headers: {} })).status).toBe(400)
      // Being signed in is no substitute for the signature.
      expect((yield* call("POST", "/api/billing/webhook", { body: event })).status).toBe(400)
      expect((yield* call("GET", "/api/billing/plan")).body.plan).toBe("free")

      expect((yield* deliver(event)).body.result).toBe("applied")
      expect((yield* deliver(event)).body.result).toBe("duplicate")
    }).pipe(Effect.provide(services().layer))
  )

  it.effect("refuses an event sent again after five minutes", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime((NOON + 301) * 1000)
      expect((yield* deliver(paid(yield* idOf("ada")))).status).toBe(400)
      expect((yield* call("GET", "/api/billing/plan")).body.plan).toBe("free")
    }).pipe(Effect.provide(services().layer))
  )

  it.effect("stops reading a body far larger than any event", () =>
    Effect.gen(function* () {
      const raw = "x".repeat(1_100_000)
      const sent = yield* call("POST", "/api/billing/webhook", {
        raw,
        cookie: "",
        headers: { "stripe-signature": `t=${NOON},v1=00` }
      })
      expect(sent.status).toBe(413)
    }).pipe(Effect.provide(services().layer))
  )
})

describe("POST /api/account/age-gate", () => {
  it.effect("answers for the learner's country and echoes none of what they typed", () =>
    Effect.gen(function* () {
      yield* atNoon
      const ask = (body: unknown, cookie = "test_session=ada") =>
        call("POST", "/api/account/age-gate", { body, cookie })
      const child = yield* ask({ birthYear: 2012, birthMonth: 3, countryCode: "FR" })
      expect(child.body).toEqual({
        decision: { _tag: "ParentalConsentRequired", countryCode: "FR", consentAge: 15 },
        decidedAt: "2026-12-20T12:00:00.000Z"
      })
      expect(child.raw).not.toContain("2012")
      // Another year typed straight after changes nothing.
      expect((yield* ask({ birthYear: 1990, birthMonth: 3, countryCode: "FR" })).body).toEqual(child.body)
      const allowed = yield* ask({ birthYear: 2012, birthMonth: 3, countryCode: "US" }, "test_session=bob")
      expect(allowed.body.decision).toEqual({ _tag: "Allowed", countryCode: "US", consentAge: 13 })
    }).pipe(Effect.provide(services().layer))
  )

  it.effect("takes only a birth month and a country", () =>
    Effect.gen(function* () {
      for (const body of [{}, { birthYear: 2012, birthMonth: 13, countryCode: "US" }, { birthYear: 2012 }, "x"]) {
        expect((yield* call("POST", "/api/account/age-gate", { body })).status, JSON.stringify(body)).toBe(422)
      }
    }).pipe(Effect.provide(services().layer))
  )
})

describe("GET /api/account/export.json", () => {
  const path = "/api/account/export.json"

  it.effect("needs a fresh sign-in", () =>
    Effect.gen(function* () {
      expect(yield* call("GET", path)).toMatchObject({
        status: 403,
        body: { error: "step_up_required", reason: "manage" }
      })
    }).pipe(Effect.provide(services().layer))
  )

  it.effect("downloads everything about the learner, whole, uncached and with no secret", () =>
    Effect.gen(function* () {
      yield* atNoon
      const principal = yield* webPrincipal(users.ada!)
      const { learnerId } = principal
      yield* accountClient(sendTo(learnerId)).putSecret({ name: "anthropic_api_key", value: Redacted.make(KEY) })
      const { store } = learnerPorts(learnerClient(sendTo(learnerId)), principal)
      yield* store.createCourse({
        eventId: EventId.make("00000000-0000-4000-8000-000000000001"),
        courseId: logic,
        title: "Logic",
        skills: [{ id: SkillId.make("tables"), name: "Truth tables", prerequisites: [] }]
      })
      const file = yield* call("GET", path, { cookie: fresh })
      expect(file.status).toBe(200)
      expect(file.headers.get("content-type")).toContain("application/json")
      expect(file.headers.get("content-disposition")).toBe('attachment; filename="socratic-tutor-export.json"')
      expect(file.headers.get("cache-control")).toBe("private, no-store")
      expect(file.body).toMatchObject({
        schemaVersion: "tutor-export-v3",
        exportedAt: "2026-12-20T12:00:00.000Z",
        sections: {
          learnerId,
          courses: [{ courseId: "logic", title: "Logic" }],
          diagrams: [{ diagramId: "dg_1" }],
          preferences: { timeZone: "UTC" },
          billing: { plan: { plan: "free" } }
        }
      })
      expect(yield* verifyExport(file.raw)).toBe(true)
      expect(file.raw).not.toContain("sk-ant-")
      expect(file.raw).not.toContain("TAIL")
    }).pipe(Effect.provide(services().layer))
  )
})
