import { Context, Effect, Layer, Option } from "effect"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"
import * as D1Client from "@effect/sql-d1/D1Client"
import {
  agentSettingsFromConfig,
  ByoKeys,
  ChatThreadStore,
  ClientMap,
  EntitlementGate,
  ModelAccess,
  PlatformKey,
  TutorAgent
} from "@tutor/agent"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import type { Principal } from "@tutor/core"
import { CorpusSearchLive, CourseDb, CourseStoreLive, VectorIndex } from "@tutor/course"
import type { LearnerId } from "@tutor/domain"
import { ANTHROPIC_KEY, type BoardClient, type LearnerClient } from "@tutor/learner-store"
import { LearnerAccounts } from "./background/deleteAccount.ts"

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

/**
 * The hosted tutor: the learner's own key only. No plan is paid for yet, so the platform key, if the stage has one,
 * is never lent to anyone; a learner without a key of their own is told to add one. Threads are kept in the isolate.
 */
export const AgentLive = TutorAgent.layer.pipe(
  Layer.provide(ModelAccess.layer),
  Layer.provide([ClientMap.layer, EntitlementGate.byoOnly, PlatformKey.layerConfig, ChatThreadStore.memory]),
  Layer.provide(ByoKeysLive)
)

/** The model settings from the environment (`AGENT_MODEL`), for every request's turn to read. */
export const AgentSettingsLive = agentSettingsFromConfig

/**
 * The shared catalogue over its D1 database: courses, their texts and the index over them. Search goes by words, since
 * no vector index is bound.
 */
export const catalogueOver = (database: D1Database) =>
  CourseStoreLive.pipe(
    Layer.provideMerge(CorpusSearchLive),
    Layer.provide(CourseDb.layerD1(database)),
    Layer.provide(VectorIndex.none)
  )
