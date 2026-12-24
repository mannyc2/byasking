import { ConfigProvider, DateTime, Effect, Layer, Option, Redacted } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { CsrfService } from "../auth/csrf.ts"
import { GlobalDatabase } from "../auth/d1Session.ts"
import { OAuthPlatform, OAuthServer } from "../auth/oauthServer.ts"
import { WebSessions } from "../auth/stepUp.ts"
import { TokenVerifierLive } from "../auth/tokenKeys.ts"
import { WorkerConfig } from "../config.ts"
import { learnerContactsOver } from "../contacts.ts"
import { ErrorReporterLive, FailureCounter, type FailurePoint } from "../errorReporter.ts"
import { UnsubscribeTokens } from "../mail.ts"
import { KvTable, tableBackend } from "../oauthStore.ts"
import {
  AgentLive,
  AgentSettingsLive,
  directoryOver,
  EdgeLimiter,
  Learners,
  type User,
  WebAccounts
} from "../services.ts"
import { CorpusIngestStarter, type CorpusIngestParams, SourceUploads } from "../workflows/corpusIngestWorkflow.ts"
import type { learnerObjects } from "./learnerObjects.ts"
import { nodeSql } from "./sqlite.ts"

/** What the app did that leaves it. */
export interface Outside {
  /** Magic links it mailed. */
  readonly links: Array<{ readonly email: string; readonly callbackPath: string }>
  /** Failures it counted. */
  readonly failures: Array<FailurePoint>
  /** Corpus ingests an upload started, in order, waiting for the workflow to run them. */
  readonly ingests: Array<{ readonly instanceId: string; readonly params: CorpusIngestParams }>
  /** The corpus bucket: texts waiting to be taken in, by key. */
  readonly uploads: Map<string, Uint8Array>
}

export const nothingYet = (): Outside => ({ links: [], failures: [], ingests: [], uploads: new Map() })

/** What the bindings are faked over. */
export interface Fakes {
  /** The directory's database, with Better Auth's `user` table in it. */
  readonly d1: D1Database
  readonly objects: Pick<ReturnType<typeof learnerObjects>, "object">
  readonly outside: Outside
  /** Everyone who can sign in, by the name their test cookie gives. */
  readonly users: Readonly<Record<string, User>>
  /** When the user of a request with this cookie signed in, in epoch milliseconds. */
  readonly signedInAt: (user: User, cookie: string) => Effect.Effect<number | undefined>
}

const execution = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} }

/**
 * The Worker's bindings, as Cloudflare hands them over, over fakes: D1 and the OAuth store on node:sqlite, sign-in by a
 * test cookie, and no limits. A layer merged after this one takes the place of the services it has.
 */
export const fakeBindings = ({ d1, objects, outside, signedInAt, users }: Fakes) => {
  const cookies = Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => headers.cookie ?? "")
  /** The person a request's test cookie names, as Better Auth would find them from their session cookie. */
  const userOf = (cookie: string) => {
    const name = /test_session=(\w+)/.exec(cookie)?.[1] ?? ""
    return Object.hasOwn(users, name) ? Option.fromUndefinedOr(users[name]) : Option.none()
  }
  return Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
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
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(cookies, userOf),
      sendMagicLink: (link) => Effect.sync(() => void outside.links.push(link)),
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    }),
    Layer.succeed(WebSessions, {
      startedAt: Effect.gen(function* () {
        const cookie = yield* cookies
        const user = userOf(cookie)
        const at = Option.isSome(user) ? yield* signedInAt(user.value, cookie) : undefined
        return Option.map(Option.fromUndefinedOr(at), DateTime.makeUnsafe)
      })
    }),
    learnerContactsOver(d1),
    UnsubscribeTokens.layer(Redacted.make("unsubscribe-test-secret")),
    directoryOver(d1),
    Layer.succeed(SourceUploads, {
      write: (key, text) => Effect.sync(() => void outside.uploads.set(key, text)),
      read: (key) => Effect.sync(() => Option.fromUndefinedOr(outside.uploads.get(key))),
      remove: (key) => Effect.sync(() => void outside.uploads.delete(key))
    }),
    // Cloudflare queues the instance and answers at once; the test runs the workflow when it chooses.
    Layer.succeed(CorpusIngestStarter, {
      start: (instance) => Effect.sync(() => (outside.ingests.push(instance), { instanceId: instance.instanceId }))
    })
  )
}

/** The services the Worker answers its routes with, over its bindings: all but the Turnstile check, which calls out. */
export const RouteServices = Layer.mergeAll(
  ErrorReporterLive,
  OAuthServer.layer,
  CsrfService.layer,
  TokenVerifierLive,
  AgentLive,
  AgentSettingsLive
)

export const CryptoLive = Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

/** The Worker's settings, and every other one a service reads, from `env` and never the machine's own. */
export const settingsFrom = (env: Readonly<Record<string, string>>) =>
  WorkerConfig.layerConfig.pipe(Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown(env))))
