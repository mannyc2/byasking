import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { ConfigProvider, DateTime, Effect, Layer, ManagedRuntime, Option, Redacted, Stream } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { HttpClient, HttpClientResponse, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as D1Client from "@effect/sql-d1/D1Client"
import { type AgentStreamEvent, TutorAgent } from "@tutor/agent"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { AUTH_MIGRATIONS_DIR } from "@tutor/auth/db/memory"
import { COURSE_MIGRATIONS_DIR } from "@tutor/course/db/memory"
import { AppRoutes } from "../../src/app.ts"
import { CsrfService } from "../../src/auth/csrf.ts"
import { GlobalDatabase, learnerOf } from "../../src/auth/d1Session.ts"
import { OAuthPlatform, OAuthServer } from "../../src/auth/oauthServer.ts"
import { StepUpGuard, WebSessions } from "../../src/auth/stepUp.ts"
import { LearnerAccounts } from "../../src/background/deleteAccount.ts"
import { TokenVerifierLive } from "../../src/auth/tokenKeys.ts"
import { TurnstileVerifier } from "../../src/auth/turnstile.ts"
import { WorkerConfig } from "../../src/config.ts"
import { ErrorReporterLive, FailureCounter, type FailurePoint } from "../../src/errorReporter.ts"
import { UnsubscribeTokens } from "../../src/mail.ts"
import { KvTable, tableBackend } from "../../src/oauthStore.ts"
import {
  catalogueOver,
  EdgeLimiter,
  type LearnerAddress,
  LearnerBoards,
  Learners,
  type User,
  WebAccounts
} from "../../src/services.ts"
import { fakeD1 } from "./fakeD1.ts"
import { learnerObjects } from "./learners.ts"
import { nodeSql } from "./nodeSql.ts"

export const ORIGIN = "https://tutor-dev.tutor.test"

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
}

export const ConfigTest = (env: TestEnv = {}) =>
  WorkerConfig.layerConfig.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ...TEST_ENV, ...env })))
  )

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

/** A fake D1 with the directory's generated migrations, the same files Alchemy applies on deploy. */
export const directoryD1 = () => {
  const fake = fakeD1()
  for (const name of readdirSync(AUTH_MIGRATIONS_DIR, { withFileTypes: true })) {
    if (name.isDirectory())
      void fake.d1.exec(readFileSync(join(AUTH_MIGRATIONS_DIR, name.name, "migration.sql"), "utf8"))
  }
  return fake
}

/** The shared catalogue over a fake D1 with its own migrations, the files a deploy applies. */
export const catalogueD1 = () => {
  const fake = fakeD1()
  for (const name of readdirSync(COURSE_MIGRATIONS_DIR, { withFileTypes: true }).toSorted((a, b) =>
    a.name.localeCompare(b.name)
  )) {
    if (name.isDirectory())
      void fake.d1.exec(readFileSync(join(COURSE_MIGRATIONS_DIR, name.name, "migration.sql"), "utf8"))
  }
  return fake
}

/** A hosted agent that answers every turn with nothing but its end. */
export const QuietAgent = Layer.succeed(TutorAgent, {
  turn: () =>
    Stream.make<ReadonlyArray<AgentStreamEvent>>({
      _tag: "Done",
      finishReason: "stop",
      inputTokens: 0,
      outputTokens: 0
    })
})

/** A step-up that always finds a sign-in from just now. */
export const FreshSignIn = StepUpGuard.layer.pipe(
  Layer.provide(Layer.succeed(WebSessions, { startedAt: Effect.asSome(DateTime.now) }))
)

/**
 * The whole app over fakes: each learner's real object in memory, D1 and the OAuth store on node:sqlite, and sign-in by
 * test cookie.
 */
export const makeTestApp = (
  options: {
    readonly env?: TestEnv
    readonly allow?: (key: string) => boolean
    readonly turnstile?: boolean
  } = {}
) => {
  const users: Record<string, User> = {
    ada: { id: "user_ada", email: "ada@example.com" },
    bob: { id: "user_bob", email: "bob@example.com" }
  }
  const { d1, log: d1Log } = directoryD1()
  const seen = {
    d1: d1Log,
    /** Calls that would wake a learner's object. */
    objectCalls: 0,
    links: [] as Array<{ readonly email: string; readonly callbackPath: string }>,
    live: [] as Array<{ readonly learner: LearnerAddress; readonly request: HttpServerRequest.HttpServerRequest }>,
    failures: [] as Array<FailurePoint>,
    limited: [] as Array<string>
  }
  const learners = learnerObjects(() => {
    seen.objectCalls++
  })
  const turnstile = fakeHttp(() => Response.json({ success: options.turnstile ?? true }))
  const event = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext

  const Bindings = Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.failures.push(point) }),
    Layer.succeed(OAuthPlatform, { kv: tableBackend(new KvTable(nodeSql())), execution: Effect.succeed(event) }),
    Layer.succeed(EdgeLimiter, {
      allow: (key) => Effect.sync(() => (seen.limited.push(key), options.allow?.(key) ?? true)),
      allowMail: (email) =>
        Effect.sync(() => (seen.limited.push(`mail:${email}`), options.allow?.(`mail:${email}`) ?? true))
    }),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => learners.object(learnerId),
      live: (learner, request) =>
        Effect.sync(() => {
          seen.live.push({ learner, request })
          return HttpServerResponse.text("forwarded")
        })
    }),
    Layer.succeed(LearnerBoards, { object: ({ learnerId }) => learners.board(learnerId) }),
    Layer.succeed(LearnerAccounts, { object: ({ learnerId }) => learners.account(learnerId) }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        Option.fromNullishOr(users[/test_session=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? ""])
      ),
      sendMagicLink: (link) => Effect.sync(() => void seen.links.push(link)),
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    }),
    QuietAgent,
    FreshSignIn,
    UnsubscribeTokens.layer(Redacted.make("unsubscribe-test-secret"))
  )
  const Services = Layer.mergeAll(
    ErrorReporterLive,
    OAuthServer.layer,
    CsrfService.layer,
    TurnstileVerifier.layer.pipe(Layer.provide(turnstile.layer)),
    TokenVerifierLive,
    catalogueOver(catalogueD1().d1)
  ).pipe(Layer.provideMerge(Bindings), Layer.provideMerge(ConfigTest(options.env)), Layer.provideMerge(CryptoTest))

  const runtime = ManagedRuntime.make(Services)
  const app = runtime.runPromise(
    Effect.gen(function* () {
      const scope = yield* Effect.scope
      return yield* HttpRouter.toHttpEffect(AppRoutes).pipe(
        Effect.provideService(Effect.scope as never, scope as never)
      )
    }).pipe(Effect.scoped)
  )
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
  const Directory = AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 })))
  /** The learner a user signs in as. */
  const learnerFor = (user: "ada" | "bob") => runtime.runPromise(Effect.provide(learnerOf(users[user]!), Directory))
  const dispose = async () => {
    await runtime.dispose()
    await learners.dispose()
  }
  return { call, dispose, learnerFor, objectOf: learners.object, runtime, seen, turnstile }
}
