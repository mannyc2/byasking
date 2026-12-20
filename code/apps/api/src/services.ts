import { Context, Effect, Layer, Option } from "effect"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"
import * as D1Client from "@effect/sql-d1/D1Client"
import {
  agentSettingsFromConfig,
  ByoKeys,
  ChatThreadStore,
  ClientMap,
  HostedStores,
  ModelAccess,
  PlatformKey,
  TutorAgent
} from "@tutor/agent"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { BillingDb, BillingLive, KnownLearner, proBudgetFromConfig, StripeConfig } from "@tutor/billing"
import type { Principal } from "@tutor/core"
import { BeatCheck, CorpusSearchLive, CourseDb, CourseStoreLive, VectorIndex } from "@tutor/course"
import type { LearnerId } from "@tutor/domain"
import { ANTHROPIC_KEY, type BoardClient, diagramClient, type LearnerClient, stageClient } from "@tutor/learner-store"
import { LearnerAccounts } from "./background/deleteAccount.ts"
import { WebAppLive } from "./config.ts"

/** Finds a learner's object: the same id in another jurisdiction is another object. */
export type LearnerAddress = Pick<Principal, "learnerId" | "jurisdiction">

/** Each learner's object: their data behind typed calls, and the live socket it holds. */
export class Learners extends Context.Service<
  Learners,
  {
    readonly object: (learner: LearnerAddress) => LearnerClient<never>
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
 * Web sign-in, kept by Better Auth. Every method answers for the request it's called in, so that one can't come from the
 * layer.
 *
 * @effect-expect-leaking HttpServerRequest
 */
export class WebAccounts extends Context.Service<
  WebAccounts,
  {
    readonly currentUser: Effect.Effect<Option.Option<User>, never, HttpServerRequest.HttpServerRequest>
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

/** Each learner's board: their stage, diagrams and skill map, behind typed calls on their object. */
export class LearnerBoards extends Context.Service<
  LearnerBoards,
  { readonly object: (learner: LearnerAddress) => BoardClient<never> }
>()("@tutor/api/services/LearnerBoards") {}

/** The learner directory over a database, outside any request: for the cron, the workflows and the hosted agent. */
export const directoryOver = (database: D1Database) =>
  AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: database })))

/**
 * The learner's own Anthropic key, from the vault in their object. The directory says which jurisdiction holds it. A
 * learner with no key has none here, and nothing else stands in for it: `ModelAccess` decides whether a paid plan's key
 * may run, never this.
 */
export const ByoKeysLive = Layer.effect(
  ByoKeys,
  Effect.gen(function* () {
    const directory = yield* AccountDirectory
    const accounts = yield* LearnerAccounts
    return ByoKeys.of({
      keyOf: (learnerId) =>
        directory.findByLearnerId(learnerId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: ({ jurisdiction }) =>
                accounts.object({ learnerId, jurisdiction }).getSecret({ name: ANTHROPIC_KEY })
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
  Effect.map(LearnerBoards, (boards) =>
    HostedStores.of({
      of: (caller) => {
        const board = boards.object(caller)
        return { diagrams: diagramClient(board, caller), stage: stageClient(board) }
      }
    })
  )
)

/**
 * The hosted tutor, drawing on the learner's own stage. Who pays is `ModelAccess.governed`'s to say: a learner with a key
 * of their own runs on that key alone, one on the paid plan runs on the platform's under the month's budget, and anyone
 * else is told to add a key or upgrade. Threads are kept in the isolate.
 */
export const AgentLive = TutorAgent.withStage.pipe(
  Layer.provide(ModelAccess.governed),
  Layer.provide([ClientMap.layer, PlatformKey.layerConfig, ChatThreadStore.memory]),
  Layer.provide([HostedStoresLive, ByoKeysLive, WebAppLive])
)

/** The model settings from the environment (`AGENT_MODEL`), for every request's turn to read. */
export const AgentSettingsLive = agentSettingsFromConfig

/** Only a learner the directory still has: an event Stripe sends after an account is deleted changes nothing. */
const KnownLearnerLive = Layer.effect(
  KnownLearner,
  Effect.map(
    AccountDirectory,
    (directory) => (learnerId) => Effect.orDie(Effect.map(directory.findByLearnerId(learnerId), Option.isSome))
  )
)

/**
 * Plans, spend, the age gate and the export over billing's database. Stripe's keys and the paid plan's budget come from
 * the environment: a stage with no Stripe sells nothing, and the budget is five dollars unless it says otherwise.
 */
export const billingWith = <E, R>(database: Layer.Layer<BillingDb, E, R>) =>
  BillingLive.pipe(Layer.provide([database, StripeConfig.layerConfig, proBudgetFromConfig, KnownLearnerLive]))
export const billingOver = (database: D1Database) => billingWith(BillingDb.layerD1(database))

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
