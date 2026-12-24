import { Clock, Effect, Layer, ManagedRuntime } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as D1Client from "@effect/sql-d1/D1Client"
import { onTestFinished } from "vitest"
import { CourseAuthor, TutorAgent } from "@tutor/agent"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { AUTH_MIGRATIONS_DIR } from "@tutor/auth/db/memory"
import { BILLING_MIGRATIONS_DIR } from "@tutor/billing/db/memory"
import { COURSE_MIGRATIONS_DIR } from "@tutor/course/db/memory"
import type { LearnerId } from "@tutor/domain"
import { AppRoutes } from "../../src/app.ts"
import { learnerOf } from "../../src/auth/d1Session.ts"
import { TurnstileVerifier } from "../../src/auth/turnstile.ts"
import {
  billingOver,
  catalogueOver,
  EdgeLimiter,
  type LearnerAddress,
  Learners,
  type User
} from "../../src/services.ts"
import { CryptoLive, fakeBindings, nothingYet, RouteServices, settingsFrom } from "../../src/testing/bindings.ts"
import { learnerObjects } from "../../src/testing/learnerObjects.ts"
import { fakeD1, migrated } from "../../src/testing/sqlite.ts"
import { fakeHttp } from "../../../../packages/domain/test/fakeHttp.ts"
import { ORIGIN } from "./connector.ts"

export { ORIGIN } from "./connector.ts"

export const TEST_ENV = {
  TUTOR_DOMAIN: "tutor.test",
  STAGE: "dev",
  CONSENT_SECRET: "test-consent-secret-at-least-32-characters",
  TOKEN_EDGE_KEY: "test-token-edge-key-at-least-32-characters",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET: "turnstile-secret"
}

/** Any setting there is, over the ones above. */
export type TestEnv = Partial<typeof TEST_ENV> & {
  readonly TOKEN_EDGE_KEY_VERSION?: string
  readonly TOKEN_EDGE_KEY_PREVIOUS?: string
  readonly ANTHROPIC_API_KEY?: string
  readonly STRIPE_SECRET_KEY?: string
  readonly STRIPE_WEBHOOK_SECRET?: string
  readonly STRIPE_PRO_PRICE_ID?: string
  readonly BILLING_PRO_CAP_CENTS?: string
}

export const ConfigTest = (env: TestEnv = {}) => settingsFrom({ ...TEST_ENV, ...env })

/** A fake D1 with the generated migrations in `directory`. */
const migratedD1 = (directory: string) => () => fakeD1(migrated(directory))
export const directoryD1 = migratedD1(AUTH_MIGRATIONS_DIR)
/** The shared catalogue's. */
export const catalogueD1 = migratedD1(COURSE_MIGRATIONS_DIR)
/** Billing's. */
export const billingD1 = migratedD1(BILLING_MIGRATIONS_DIR)

const USERS: Record<string, User> = {
  ada: { id: "user_ada", email: "ada@example.com" },
  bob: { id: "user_bob", email: "bob@example.com" }
}

/** A cookie for a page signed in as this user: just now, or an hour ago. */
export const signedInAs = (user: string, { stale = false } = {}) => `test_session=${user}${stale ? "; stale=1" : ""}`

export interface TestAppOptions {
  readonly env?: TestEnv
  readonly allow?: (key: string) => boolean
  readonly turnstile?: boolean
  /** How Stripe answers, which is with a page to go to unless this says otherwise. */
  readonly stripe?: () => Response
  /** The hosted tutor, in place of the real one. */
  readonly tutor?: TutorAgent["Service"]
  /** What answers the studio's questions to the model, in place of the real one. */
  readonly author?: CourseAuthor["Service"]
}

/**
 * The whole app over fakes: each learner's real object in memory, D1 and the OAuth store on node:sqlite, and sign-in by
 * test cookie. Every test of a route goes through this one app, so it meets the middleware its caller would.
 */
export const makeTestApp = (options: TestAppOptions = {}) => {
  const { d1, log: d1Log } = directoryD1()
  // Better Auth makes this table in the directory's database. The app reads only these columns.
  void d1.exec(`CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT NOT NULL)`)
  for (const { email, id } of Object.values(USERS)) void d1.exec(`INSERT INTO "user" VALUES ('${id}', '${email}')`)
  const seen = {
    ...nothingYet(),
    d1: d1Log,
    /** Calls that would wake a learner's object. */
    objectCalls: 0,
    live: [] as Array<{ readonly learner: LearnerAddress; readonly request: HttpServerRequest.HttpServerRequest }>,
    limited: [] as Array<string>
  }
  const learners = learnerObjects({
    onCall: () => {
      seen.objectCalls++
    }
  })
  const turnstile = fakeHttp(() => Response.json({ success: options.turnstile ?? true }))
  const stripe = fakeHttp(options.stripe ?? (() => Response.json({ url: "https://checkout.stripe.com/c/pay/cs_1" })))
  const catalogue = catalogueD1().d1
  const allow = (key: string) => Effect.sync(() => (seen.limited.push(key), options.allow?.(key) ?? true))

  const Bindings = Layer.mergeAll(
    fakeBindings({
      d1,
      objects: learners,
      outside: seen,
      users: USERS,
      // Just now, or an hour ago for a cookie that says it's stale.
      signedInAt: (_, cookie) =>
        Effect.map(Clock.currentTimeMillis, (now) => (cookie.includes("stale=1") ? now - 3_600_000 : now))
    }),
    Layer.succeed(EdgeLimiter, { allow, allowMail: (email) => allow(`mail:${email}`) }),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => learners.object(learnerId),
      live: (learner, request) =>
        Effect.sync(() => {
          seen.live.push({ learner, request })
          return HttpServerResponse.text("forwarded")
        })
    })
  )
  const Services = Layer.mergeAll(
    RouteServices,
    // The later of two layers for one service is the one that stands.
    TurnstileVerifier.layer.pipe(Layer.provide(turnstile.layer)),
    options.tutor === undefined ? Layer.empty : Layer.succeed(TutorAgent, options.tutor),
    options.author === undefined ? Layer.empty : Layer.succeed(CourseAuthor, options.author)
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(catalogueOver(catalogue), billingOver(billingD1().d1))),
    Layer.provideMerge(Bindings),
    Layer.provideMerge(Layer.mergeAll(ConfigTest(options.env), CryptoLive, stripe.layer))
  )

  const runtime = ManagedRuntime.make(Services)
  const app = runtime.runPromise(
    Effect.gen(function* () {
      const scope = yield* Effect.scope
      return yield* HttpRouter.toHttpEffect(AppRoutes).pipe(
        Effect.provideService(Effect.scope as never, scope as never)
      )
    }).pipe(Effect.scoped)
  )
  /** One request to the app. A stream it answers with stops when its reader goes away, as a Worker's does. */
  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    const handler = await app
    const request = HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
    return runtime.runPromise(
      handler.pipe(
        Effect.withErrorReporting,
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.map((response) => HttpServerResponse.toWeb(response)),
        Effect.scoped
      )
    )
  }
  /** A call, with its answer read. A body goes as JSON, or as it is when it's text already. */
  const ask = async (path: string, { body, headers, method = "GET" }: Ask = {}) => {
    const response = await call(path, {
      method,
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) })
    })
    const raw = await response.text()
    const isJson = response.headers.get("content-type")?.includes("json") === true && raw !== ""
    return { status: response.status, headers: response.headers, raw, json: isJson ? JSON.parse(raw) : undefined }
  }
  /** A call from one of our own pages, the way a browser sends one: signed in just now as Ada unless it says. */
  const page = (path: string, { headers, stale = false, user = "ada", ...init }: PageCall = {}) =>
    ask(path, {
      ...init,
      headers: {
        ...(user === null ? {} : { cookie: signedInAs(user, { stale }) }),
        origin: ORIGIN,
        "sec-fetch-site": "same-origin",
        ...headers
      }
    })
  /** A call from one of the learner's own devices, which has a token and no page. */
  const device = (token: string, path: string, { headers, ...init }: Ask = {}) =>
    ask(path, { ...init, headers: { authorization: `Bearer ${token}`, ...headers } })

  const Directory = AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 })))
  /** The learner a user signs in as. */
  const learnerFor = (user: "ada" | "bob") => runtime.runPromise(Effect.provide(learnerOf(USERS[user]!), Directory))
  const dispose = async () => {
    await runtime.dispose()
    await learners.dispose()
  }
  return {
    ask,
    call,
    catalogue,
    device,
    dispose,
    /** Every change pushed to the learner's open pages, as a page reads it. */
    heardBy: (learnerId: LearnerId) => learners.host(learnerId).heard,
    learnerFor,
    objectOf: learners.object,
    page,
    runtime,
    seen,
    stripe: stripe.requests,
    turnstile
  }
}

/** A request a test makes. */
interface Ask {
  readonly method?: string
  readonly body?: unknown
  readonly headers?: Record<string, string>
}
interface PageCall extends Ask {
  /** Who is signed in, or null for nobody. */
  readonly user?: string | null
  /** Whether they signed in an hour ago and not just now. */
  readonly stale?: boolean
}

/** The app for the test that is running, taken down when it ends. */
export const appForTest = (options?: TestAppOptions) => {
  const app = makeTestApp(options)
  onTestFinished(app.dispose)
  return app
}
