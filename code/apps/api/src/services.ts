import { Context, type Effect, type Option } from "effect"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"
import type { LearnerStore, Principal } from "@tutor/core"
import type { LearnerId } from "@tutor/domain"

/** Each learner's object: their store, and the live socket it holds. */
export class Learners extends Context.Service<Learners, {
  readonly store: (principal: Principal) => LearnerStore["Service"]
  /** Forwards a WebSocket upgrade. The answer is the object's own, a 101 that carries the socket. */
  readonly live: (
    learnerId: LearnerId,
    request: HttpServerRequest.HttpServerRequest
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
}>()("tutor/api/Learners") {}

/** A coarse per-token limit at the edge, so a runaway client is stopped before it wakes a learner's object. */
export class EdgeLimiter extends Context.Service<EdgeLimiter, {
  readonly allow: (key: string) => Effect.Effect<boolean>
}>()("tutor/api/EdgeLimiter") {}

export interface User {
  readonly id: string
  readonly email: string
}

/** Web sign-in, kept by Better Auth. */
export class WebAccounts extends Context.Service<WebAccounts, {
  readonly currentUser: Effect.Effect<Option.Option<User>, never, HttpServerRequest.HttpServerRequest>
  /** Mails a link that lands on `callbackPath`, signed in. */
  readonly sendMagicLink: (
    link: { readonly email: string; readonly callbackPath: string }
  ) => Effect.Effect<void, never, HttpServerRequest.HttpServerRequest>
  /** Better Auth's own routes under /auth/. */
  readonly routes: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
}>()("tutor/api/WebAccounts") {}

/** Where to reach a learner outside the app. None once their account is gone. */
export class LearnerContacts extends Context.Service<LearnerContacts, {
  readonly emailOf: (learnerId: LearnerId) => Effect.Effect<Option.Option<string>>
}>()("tutor/api/LearnerContacts") {}
