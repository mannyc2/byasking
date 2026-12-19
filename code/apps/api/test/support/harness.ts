import { ConfigProvider, Effect, Layer, ManagedRuntime, Option } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { HttpClient, HttpClientResponse, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import type { Principal } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { inProcessStore, LearnerEngine } from "@tutor/learner-store"
import { GLOBAL_MIGRATIONS } from "@tutor/auth"
import { AppRoutes } from "../../src/app.ts"
import { CsrfService } from "../../src/auth/csrf.ts"
import { GlobalDatabase } from "../../src/auth/d1Session.ts"
import { OAuthPlatform, OAuthServer } from "../../src/auth/oauthServer.ts"
import { TurnstileVerifier } from "../../src/auth/turnstile.ts"
import { WorkerConfig } from "../../src/config.ts"
import { ErrorReporterLive, FailureCounter, type FailurePoint } from "../../src/errorReporter.ts"
import { KvTable, tableBackend } from "../../src/oauthStore.ts"
import { EdgeLimiter, Learners, type User, WebAccounts } from "../../src/services.ts"
import { LearnerCredentials, TokenEdgeVerifier, TokenKeyRing } from "../../src/v3Bridge.ts"
import { fakeD1 } from "./fakeD1.ts"
import { nodeSql } from "./nodeSql.ts"

export const ORIGIN = "https://tutor-dev.tutor.test"

export const TEST_ENV = {
  TUTOR_DOMAIN: "tutor.test",
  STAGE: "dev",
  CONSENT_SECRET: "test-consent-secret-at-least-32-characters",
  TOKEN_EDGE_KEY: "test-token-edge-key-at-least-32-characters",
  ANALYTICS_KEY: "test-analytics-key-at-least-32-characters",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET: "turnstile-secret"
}

export const ConfigTest = (env: Partial<typeof TEST_ENV> = {}) =>
  WorkerConfig.layerConfig.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ...TEST_ENV, ...env }))))

export const CryptoTest = Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

/** An HttpClient that answers from a function and remembers what it was asked. */
export const fakeHttp = (answer: (request: Request) => Response) => {
  const requests: Array<{ readonly url: string; readonly headers: Headers; readonly body: string }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
        const headers = new Headers(request.headers)
        requests.push({ url: url.toString(), headers, body })
        return HttpClientResponse.fromWeb(request, answer(new Request(url, { method: request.method, headers })))
      })
    )
  )
  return { layer, requests }
}

/** The whole app over fakes: learners' stores in memory, D1 and the OAuth store on node:sqlite, sign-in by test cookie. */
export const makeTestApp = (options: {
  readonly env?: Partial<typeof TEST_ENV>
  /** What a learner's object says about a personal token. By default every token the edge accepts stands. */
  readonly credential?: () => Option.Option<Pick<Principal, "tokenId" | "agent" | "scopes">>
  readonly allow?: (key: string) => boolean
  readonly turnstile?: boolean
} = {}) => {
  const users: Record<string, User> = {
    ada: { id: "acct_ada", email: "ada@example.com" },
    bob: { id: "acct_bob", email: "bob@example.com" }
  }
  const { d1, log: d1Log } = fakeD1()
  for (const migration of GLOBAL_MIGRATIONS) void d1.exec(migration.sql)
  const engines = new Map<string, LearnerEngine>()
  const engineFor = (learnerId: string) => {
    const engine = engines.get(learnerId) ??
      new LearnerEngine(nodeSql(), { schedule: ladderNext, newId: () => crypto.randomUUID() })
    engines.set(learnerId, engine)
    return engine
  }
  const seen = {
    d1: d1Log,
    /** Calls that would wake a learner's object. */
    objectCalls: 0,
    links: [] as Array<{ readonly email: string; readonly callbackPath: string }>,
    live: [] as Array<{ readonly learnerId: string; readonly request: HttpServerRequest.HttpServerRequest }>,
    failures: [] as Array<FailurePoint>,
    limited: [] as Array<string>
  }
  const turnstile = fakeHttp(() => Response.json({ success: options.turnstile ?? true }))
  const event = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext

  const Bindings = Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.failures.push(point) }),
    Layer.succeed(OAuthPlatform, { kv: tableBackend(new KvTable(nodeSql())), execution: Effect.succeed(event) }),
    Layer.succeed(EdgeLimiter, {
      allow: (key) => Effect.sync(() => (seen.limited.push(key), options.allow?.(key) ?? true))
    }),
    Layer.succeed(LearnerCredentials, {
      authenticate: () =>
        Effect.sync(() => {
          seen.objectCalls++
          return options.credential === undefined
            ? Option.some({ tokenId: "tok_1", agent: "claude_code", scopes: ["tutor:read", "tutor:write"] } as unknown as Principal)
            : options.credential()
        })
    }),
    Layer.succeed(Learners, {
      store: (principal) => {
        const store = inProcessStore(engineFor(principal.learnerId), principal)
        return {
          call: (contract, input) => {
            seen.objectCalls++
            return store.call(contract, input)
          }
        }
      },
      live: (learnerId, request) =>
        Effect.sync(() => {
          seen.live.push({ learnerId, request })
          return HttpServerResponse.text("forwarded")
        })
    }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        Option.fromNullishOr(users[/test_session=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? ""])),
      sendMagicLink: (link) => Effect.sync(() => void seen.links.push(link)),
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    })
  )
  const Services = Layer.mergeAll(
    ErrorReporterLive,
    OAuthServer.layer,
    CsrfService.layer,
    TurnstileVerifier.layer.pipe(Layer.provide(turnstile.layer)),
    TokenEdgeVerifier.layer.pipe(
      Layer.provide(Layer.effect(TokenKeyRing, Effect.flatMap(WorkerConfig, ({ tokenEdgeKey }) =>
        TokenKeyRing.make(1, [[1, tokenEdgeKey]]))))
    )
  ).pipe(Layer.provideMerge(Bindings), Layer.provideMerge(ConfigTest(options.env)), Layer.provideMerge(CryptoTest))

  const runtime = ManagedRuntime.make(Services)
  const app = runtime.runPromise(Effect.gen(function*() {
    const scope = yield* Effect.scope
    return yield* HttpRouter.toHttpEffect(AppRoutes).pipe(Effect.provideService(Effect.scope as never, scope as never))
  }).pipe(Effect.scoped))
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
  return { call, engineFor, runtime, seen, turnstile, users }
}
