import { ConfigProvider, Console, type Context, DateTime, Effect, Layer, Option, Redacted, References } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { BillingDbMemory } from "@tutor/billing/db/memory"
import { BeatCheck, CorpusSearchLive, CourseStoreLive, VectorIndex } from "@tutor/course"
import { CourseDbMemory } from "@tutor/course/db/memory"
import { CsrfService } from "@tutor/api/auth/csrf"
import { GlobalDatabase } from "@tutor/api/auth/d1Session"
import { OAuthPlatform, OAuthServer } from "@tutor/api/auth/oauthServer"
import { StepUpGuard, WebSessions } from "@tutor/api/auth/stepUp"
import { TokenVerifierLive } from "@tutor/api/auth/tokenKeys"
import { TurnstileVerifier } from "@tutor/api/auth/turnstile"
import { LearnerAccounts } from "@tutor/api/background/deleteAccount"
import { WorkerConfig } from "@tutor/api/config"
import { ErrorReporterLive, FailureCounter, type FailurePoint } from "@tutor/api/errorReporter"
import { UnsubscribeTokens } from "@tutor/api/mail"
import { KvTable, tableBackend } from "@tutor/api/oauthStore"
import {
  AgentLive,
  AgentSettingsLive,
  billingWith,
  directoryOver,
  EdgeLimiter,
  LearnerBoards,
  Learners,
  type User,
  WebAccounts
} from "@tutor/api/services"
import { AccountAccessLive, signInRecordsOver } from "@tutor/api/workflows/bindings"
import { CorpusIngestStarter, type CorpusIngestParams, SourceUploads } from "@tutor/api/workflows/corpusIngestWorkflow"
import { type globalDatabase, isPerson, USERS } from "./directory.ts"
import { type ModelCall, nodeSql, type outsideWorld } from "./fakes.ts"
import type { learnerObjects } from "./learners.ts"

/** The platform's own model key. A learner without a key of their own must never be lent it. */
export const PLATFORM_KEY = "sk-ant-api03-platform-key-that-must-never-be-lent"

/** The secret Stripe signs its webhooks with, for a test to sign one as Stripe would. */
export const STRIPE_WEBHOOK_SECRET = "whsec_e2e-webhook-secret"

/**
 * The Worker's settings on a developer's stage, with the platform key set so a fallback to it would show, and Stripe
 * in test mode.
 */
const ENV = {
  TUTOR_DOMAIN: "tutor.test",
  STAGE: "dev",
  CONSENT_SECRET: "e2e-consent-secret-at-least-32-characters",
  TOKEN_EDGE_KEY: "e2e-token-edge-key-at-least-32-characters",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET: "turnstile-secret",
  ANTHROPIC_API_KEY: PLATFORM_KEY,
  STRIPE_SECRET_KEY: "sk_test_e2e-stripe-secret-key",
  STRIPE_WEBHOOK_SECRET,
  STRIPE_PRO_PRICE_ID: "price_e2e_pro"
}

/** What the stack did that leaves it: magic links it mailed, failures it counted, lines it logged, model calls. */
export interface Outside {
  readonly links: Array<{ readonly email: string; readonly callbackPath: string }>
  readonly failures: Array<FailurePoint>
  readonly lines: Array<string>
  readonly model: ReadonlyArray<ModelCall>
  /** What was asked of Stripe. */
  readonly stripe: ReadonlyArray<{ readonly path: string; readonly form: URLSearchParams }>
  /** Corpus ingests an upload started, waiting for the workflow to run them. */
  readonly ingests: Array<{ readonly instanceId: string; readonly params: CorpusIngestParams }>
  /** The corpus bucket: texts waiting to be taken in, by key. */
  readonly uploads: Map<string, Uint8Array>
}

/** The fakes and records the stack's services are made over. */
export interface StackParts {
  readonly clock: Context.Context<never>
  readonly global: ReturnType<typeof globalDatabase>
  readonly objects: ReturnType<typeof learnerObjects>
  readonly world: ReturnType<typeof outsideWorld>
  readonly outside: Outside
  /** When each person last signed in, by user id, on the stack's clock. */
  readonly signedIn: ReadonlyMap<string, number>
  /** Settings over {@link ENV}, as a stage might set them. */
  readonly env: Readonly<Record<string, string>>
}

/** The person a request's test cookie names, as Better Auth would find them from their session cookie. */
const personOf = (headers: HttpServerRequest.HttpServerRequest["headers"]) => {
  const name = /test_session=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? ""
  return isPerson(name) ? Option.some<User>(USERS[name]) : Option.none<User>()
}

/** The Worker's bindings, as Cloudflare hands them over, over the fakes. */
const bindings = ({ global, objects, outside, signedIn }: StackParts) => {
  const recording: Console.Console = {
    ...globalThis.console,
    info: (...args) => void outside.lines.push(args.join(" ")),
    error: (...args) => void outside.lines.push(args.join(" ")),
    warn: (...args) => void outside.lines.push(args.join(" "))
  }
  const execution = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} }
  return Layer.mergeAll(
    Layer.succeed(GlobalDatabase, global.d1),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void outside.failures.push(point) }),
    Layer.succeed(OAuthPlatform, {
      kv: tableBackend(new KvTable(nodeSql())),
      // SAFETY: the three members of ExecutionContext the OAuth library calls; none of them does anything here.
      execution: Effect.succeed(execution as unknown as ExecutionContext)
    }),
    Layer.succeed(EdgeLimiter, { allow: () => Effect.succeed(true), allowMail: () => Effect.succeed(true) }),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => objects.object(learnerId),
      live: () => Effect.succeed(HttpServerResponse.text("forwarded"))
    }),
    Layer.succeed(LearnerBoards, { object: ({ learnerId }) => objects.board(learnerId) }),
    Layer.succeed(LearnerAccounts, { object: ({ learnerId }) => objects.account(learnerId) }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => personOf(headers)),
      sendMagicLink: (link) => Effect.sync(() => void outside.links.push(link)),
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    }),
    StepUpGuard.layer.pipe(
      Layer.provide(
        Layer.succeed(WebSessions, {
          startedAt: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
            Option.flatMap(personOf(headers), ({ id }) =>
              Option.map(Option.fromUndefinedOr(signedIn.get(id)), DateTime.makeUnsafe)
            )
          )
        })
      )
    ),
    UnsubscribeTokens.layer(Redacted.make("e2e-unsubscribe-secret")),
    directoryOver(global.d1),
    signInRecordsOver(global.d1),
    Layer.succeed(SourceUploads, {
      write: (key, text) => Effect.sync(() => void outside.uploads.set(key, text)),
      read: (key) => Effect.sync(() => Option.fromUndefinedOr(outside.uploads.get(key))),
      remove: (key) => Effect.sync(() => void outside.uploads.delete(key))
    }),
    // Cloudflare queues the instance and answers at once; the test runs the workflow when it chooses.
    Layer.succeed(CorpusIngestStarter, {
      start: (instance) => Effect.sync(() => (outside.ingests.push(instance), { instanceId: instance.instanceId }))
    }),
    Layer.succeed(Console.Console, recording),
    // The drivers log every query at Info. Warnings and failures are what a run needs to show.
    Layer.succeed(References.MinimumLogLevel, "Warn")
  )
}

/** The shared catalogue on SQLite, as the Worker has it on D1, with no vector index bound. */
const Catalogue = BeatCheck.layer.pipe(
  Layer.provideMerge(CourseStoreLive),
  Layer.provideMerge(CorpusSearchLive),
  Layer.provide([CourseDbMemory, VectorIndex.none])
)

/**
 * Every service the Worker runs its routes and background work with, over the fakes, on the stack's clock. Billing is on
 * SQLite as the Worker has it on D1, and calls Stripe through the outside world.
 */
export const stackServices = (parts: StackParts) =>
  Layer.mergeAll(
    ErrorReporterLive,
    OAuthServer.layer,
    CsrfService.layer,
    TurnstileVerifier.layer,
    TokenVerifierLive,
    AccountAccessLive,
    AgentLive,
    AgentSettingsLive
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(Catalogue, billingWith(BillingDbMemory))),
    Layer.provideMerge(bindings(parts)),
    Layer.provideMerge(WorkerConfig.layerConfig),
    Layer.provideMerge(Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto)),
    Layer.provideMerge(SecureRandom.layerWebCrypto),
    Layer.provideMerge(parts.world.layer),
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({ ...ENV, ...parts.env }))),
    Layer.provideMerge(Layer.succeedContext(parts.clock))
  )
