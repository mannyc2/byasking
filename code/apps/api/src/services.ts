import { Context, type Effect, type Option } from "effect"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"
import type { Principal } from "@tutor/core"
import type { LearnerId } from "@tutor/domain"
import type { LearnerClient } from "@tutor/learner-store"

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
