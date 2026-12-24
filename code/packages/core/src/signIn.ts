import { Context, Effect, Layer, Option, Redacted } from "effect"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
import type { RateLimited } from "@tutor/domain"
import type { ConnectedAgents } from "./capabilities/agents.ts"
import type { Account } from "./capabilities/account.ts"
import type { CurrentReader } from "./capabilities/courseReader.ts"
import type { DeviceCodes } from "./capabilities/devices.ts"
import type { GradeBook } from "./capabilities/grades.ts"
import type { SettingsStore } from "./capabilities/settings.ts"
import type { SkillMapEditor } from "./capabilities/skillMap.ts"
import type { PersonalTokens } from "./capabilities/tokens.ts"
import type { CrossOrigin, SignedOut, StepUpReason, StepUpRequired } from "./declared.ts"
import { Declared } from "./declared.ts"
import type { ClientInteraction } from "./ports/ClientInteraction.ts"
import type { DiagramStore } from "./ports/DiagramStore.ts"
import type { JobRunner } from "./ports/JobRunner.ts"
import type { KeyVault } from "./ports/KeyVault.ts"
import type { LearnerStore } from "./ports/LearnerStore.ts"
import type { StageStore } from "./ports/StageStore.ts"
import type { TranscriptStore } from "./ports/TranscriptStore.ts"
import type { CurrentPrincipal } from "./principal.ts"

// How a request over HTTP says who it's from: the sign-in cookie of our own pages, or the bearer token a device holds.

/** The cookie our own pages are signed in by. */
export const SESSION_COOKIE = "__Host-tutor.session_token"

/** Whether this call's sign-in is recent enough for the account's most serious changes. */
export class RecentSignIn extends Context.Service<
  RecentSignIn,
  { readonly require: (reason: StepUpReason) => Effect.Effect<void, StepUpRequired> }
>()("@tutor/core/signIn/RecentSignIn") {}

/** Runs `change` only after a recent sign-in. */
export const afterSignIn =
  (reason: StepUpReason) =>
  <A, E, R>(change: Effect.Effect<A, E, R>) =>
    Effect.andThen(
      RecentSignIn.use((recent) => recent.require(reason)),
      change
    )

/** Who a page is being shown to, for the few answers that don't need anyone signed in. */
export class CurrentVisitor extends Context.Service<
  CurrentVisitor,
  {
    /** The address they signed in with. None for a visitor, or an account that's gone. */
    readonly email: Effect.Effect<Option.Option<string>>
  }
>()("@tutor/core/signIn/CurrentVisitor") {}

/** Everything a signed-in call brings with it: who is calling, and their own data. */
export type Caller =
  | Account
  | ClientInteraction
  | ConnectedAgents
  | CurrentPrincipal
  | CurrentReader
  | CurrentVisitor
  | DeviceCodes
  | DiagramStore
  | GradeBook
  | JobRunner
  | KeyVault
  | LearnerStore
  | PersonalTokens
  | RecentSignIn
  | SettingsStore
  | SkillMapEditor
  | StageStore
  | TranscriptStore

/** Finds the caller of the request at hand. The server makes one for each request. */
export class Callers extends Context.Service<
  Callers,
  {
    /** The bearer token the request carries, if it carries one. */
    readonly bearer: Option.Option<Redacted.Redacted<string>>
    readonly fromBearer: (
      token: Redacted.Redacted<string>
    ) => Effect.Effect<Context.Context<Caller>, SignedOut | RateLimited>
    /** The cookie counts for our own pages only: a browser sends it from any site. */
    readonly fromCookie: Effect.Effect<Context.Context<Caller>, SignedOut | CrossOrigin>
    /** What a visitor nobody knows brings. */
    readonly visitor: Context.Context<CurrentReader | CurrentVisitor>
  }
>()("@tutor/core/signIn/Callers") {}

/** Lets a call in once it says who it's from, and gives it that learner's own data. */
// oxlint-disable-next-line effecttsgo/leaking-requirements -- a middleware says what it needs, and the server gives it for each request
export class SignedIn extends HttpApiMiddleware.Service<SignedIn, { provides: Caller; requires: Callers }>()(
  "@tutor/core/signIn/SignedIn",
  {
    error: [Declared.SignedOut, Declared.CrossOrigin, Declared.RateLimited],
    // Tried in this order. A device that sends a token has no cookie, so a bad token ends as signed out.
    security: {
      bearer: HttpApiSecurity.bearer,
      cookie: HttpApiSecurity.apiKey({ in: "cookie", key: SESSION_COOKIE })
    }
  }
) {
  static readonly layer = Layer.succeed(SignedIn, {
    bearer: (answer, { credential }) =>
      Callers.use((callers) =>
        Effect.flatMap(callers.fromBearer(credential), (caller) => Effect.provideContext(answer, caller))
      ),
    // The server reads the cookie itself, since the sign-in library checks it against the session it keeps.
    cookie: (answer) =>
      Callers.use((callers) => Effect.flatMap(callers.fromCookie, (caller) => Effect.provideContext(answer, caller)))
  })
}

/**
 * Lets anyone in, and knows them if they're signed in. A cookie that doesn't count leaves its caller a visitor. A token
 * that doesn't is refused, since whoever sent it means to be someone.
 */
export class AnyVisitor extends HttpApiMiddleware.Service<
  AnyVisitor,
  { provides: CurrentReader | CurrentVisitor; requires: Callers }
>()("@tutor/core/signIn/AnyVisitor", { error: [Declared.SignedOut, Declared.RateLimited] }) {
  static readonly layer = Layer.succeed(AnyVisitor, (answer) =>
    Callers.use((callers) => {
      const who: Effect.Effect<Context.Context<CurrentReader | CurrentVisitor>, SignedOut | RateLimited> = Option.match(
        callers.bearer,
        {
          onNone: () => Effect.orElseSucceed(callers.fromCookie, () => callers.visitor),
          onSome: callers.fromBearer
        }
      )
      return Effect.flatMap(who, (known) => Effect.provideContext(answer, known))
    })
  )
}
