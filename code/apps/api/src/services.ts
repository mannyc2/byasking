import { Context, type DateTime, Effect, Layer, Option } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"
import {
  agentSettingsFromConfig,
  ByoKeys,
  ChatThreadStore,
  ClientMap,
  CourseAuthor,
  HostedStores,
  ModelAccess,
  PlatformKey,
  TutorAgent
} from "@tutor/agent"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import {
  BillingDb,
  BillingLive,
  freeUseFromConfig,
  KnownLearner,
  proBudgetFromConfig,
  StripeConfig
} from "@tutor/billing"
import type { Principal } from "@tutor/core"
import { BeatCheck, CorpusSearchLive, CourseDb, CourseStoreLive, VectorIndex } from "@tutor/course"
import type { LearnerId } from "@tutor/domain"
import { ANTHROPIC_KEY, type LearnerClient, learnerPorts } from "@tutor/learner-store"
import { CsrfService } from "./auth/csrf.ts"
import { OAuthServer } from "./auth/oauthServer.ts"
import { TokenVerifierLive } from "./auth/tokenKeys.ts"
import { WebAppLive } from "./config.ts"
import { ErrorReporterLive } from "./errorReporter.ts"

/** Finds a learner's object: the same id in another jurisdiction is another object. */
export type LearnerAddress = Pick<Principal, "learnerId" | "jurisdiction">

/** Each learner's object: their data behind typed calls, and the live socket it holds. */
export class Learners extends Context.Service<
  Learners,
  {
    readonly object: (learner: LearnerAddress) => LearnerClient
    /** Forwards a WebSocket upgrade. The answer is the object's own, a 101 that carries the socket. */
    readonly live: (
      learner: LearnerAddress,
      request: HttpServerRequest.HttpServerRequest
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
  }
>()("@tutor/api/services/Learners") {}

/** Limits at the edge, so a runaway client is stopped before it wakes a learner's object or sends mail. */
export class EdgeLimiter extends Context.Service<
  EdgeLimiter,
  {
    /** A coarse limit on calls, per token or per address they come from. */
    readonly allow: (key: string) => Effect.Effect<boolean>
    /** A tight limit on sign-in mail, so nobody can fill a stranger's inbox. */
    readonly allowMail: (email: string) => Effect.Effect<boolean>
  }
>()("@tutor/api/services/EdgeLimiter") {}

export interface User {
  readonly id: string
  readonly email: string
}

/**
 * Someone signed in on the web, and when their session began. A new sign-in is a new session, so that is when they last
 * signed in, however long the session has been kept alive since.
 */
export interface SignedInUser extends User {
  readonly signedInAt: DateTime.Utc
}

/**
 * Web sign-in, kept by Better Auth. Every method answers for the request it's called in, so that one can't come from the
 * layer.
 *
 * @effect-expect-leaking HttpServerRequest
 */
export class WebAccounts extends Context.Service<
  WebAccounts,
  {
    readonly currentUser: Effect.Effect<Option.Option<SignedInUser>, never, HttpServerRequest.HttpServerRequest>
    /** Mails a link that lands on `callbackPath`, signed in. */
    readonly sendMagicLink: (link: {
      readonly email: string
      readonly callbackPath: string
    }) => Effect.Effect<void, never, HttpServerRequest.HttpServerRequest>
    /** Better Auth's own routes under /auth/. */
    readonly routes: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
  }
>()("@tutor/api/services/WebAccounts") {}

/** Where to reach a learner outside the app. None once their account is gone. */
export class LearnerContacts extends Context.Service<
  LearnerContacts,
  {
    readonly emailOf: (learnerId: LearnerId) => Effect.Effect<Option.Option<string>>
  }
>()("@tutor/api/services/LearnerContacts") {}

/** The learner directory over a database, outside any request: for the cron, the workflows and the hosted agent. */
export const directoryOver = (database: D1Database) =>
  AccountDirectory.layer.pipe(Layer.provide(AuthDb.layerD1(database)))

/**
 * The learner's own Anthropic key, from the vault in their object. The directory says which jurisdiction holds it. A
 * learner with no key has none here, and nothing else stands in for it: `ModelAccess` decides whether a paid plan's key
 * may run, never this.
 */
export const ByoKeysLive = Layer.effect(
  ByoKeys,
  Effect.gen(function* () {
    const directory = yield* AccountDirectory
    const learners = yield* Learners
    return ByoKeys.of({
      keyOf: (learnerId) =>
        directory.findByLearnerId(learnerId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: ({ jurisdiction }) =>
                learners.object({ learnerId, jurisdiction }).getSecret({ name: ANTHROPIC_KEY })
            })
          ),
          Effect.orDie
        )
    })
  })
)

/** Where a hosted turn draws: the caller's own stage and diagrams, over their object, which their page shows live. */
export const HostedStoresLive = Layer.effect(
  HostedStores,
  Effect.map(Learners, (learners) =>
    HostedStores.of({
      of: (caller) => {
        const { own } = learnerPorts(learners.object(caller), caller)
        return { diagrams: own, stage: own }
      }
    })
  )
)

/**
 * The hosted tutor, drawing on the learner's own stage. Who pays is `ModelAccess`'s to say: a learner with a key
 * of their own runs on that key alone, one on the paid plan runs on the platform's under the month's budget, anyone else
 * has one lesson on it free, and after that is told to add a key or upgrade. Threads are kept in the isolate. What the studio asks the model is paid for the
 * same way.
 */
const AgentLive = Layer.mergeAll(TutorAgent.layer, CourseAuthor.layer).pipe(
  Layer.provide(ModelAccess.layer),
  Layer.provide([ClientMap.layer, PlatformKey.layerConfig, ChatThreadStore.memory]),
  Layer.provide([HostedStoresLive, ByoKeysLive, WebAppLive])
)

/** Only a learner the directory still has: an event Stripe sends after an account is deleted changes nothing. */
const KnownLearnerLive = Layer.effect(
  KnownLearner,
  Effect.map(
    AccountDirectory,
    (directory) => (learnerId) => Effect.orDie(Effect.map(directory.findByLearnerId(learnerId), Option.isSome))
  )
)

/**
 * Plans, spend, the age gate and the export over billing's database. Stripe's keys, the paid plan's budget and what is
 * given away come from the environment: a stage with no Stripe sells nothing, one with no model key gives nothing away,
 * and the amounts are billing's own unless it says otherwise.
 */
export const billingOver = (database: D1Database) =>
  BillingLive.pipe(
    Layer.provide([
      BillingDb.layerD1(database),
      StripeConfig.layerConfig,
      proBudgetFromConfig,
      freeUseFromConfig,
      KnownLearnerLive
    ])
  )

/**
 * The shared catalogue over its D1 database: courses, their texts, the index over them and the check of what beats cite.
 * Search goes by words, since no vector index is bound.
 */
export const catalogueOver = (database: D1Database) =>
  BeatCheck.layer.pipe(
    Layer.provideMerge(CourseStoreLive),
    Layer.provideMerge(CorpusSearchLive),
    Layer.provide(CourseDb.layerD1(database)),
    Layer.provide(VectorIndex.none)
  )

/** What the services sign, hash and draw at random with. */
export const CryptoLive = Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

/**
 * The services the routes answer with, over the bindings, billing and the catalogue: all but the Turnstile check, which
 * calls out, so a test gives it an HTTP client of its own.
 */
export const RouteServicesLive = Layer.mergeAll(
  ErrorReporterLive,
  OAuthServer.layer,
  CsrfService.layer,
  TokenVerifierLive,
  AgentLive,
  // The model settings from the environment (`AGENT_MODEL`), for every request's turn to read.
  agentSettingsFromConfig
)
