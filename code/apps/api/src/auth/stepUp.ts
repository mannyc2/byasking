import { Context, DateTime, Duration, Effect, Layer, Option, Predicate, Result, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { WebAccounts } from "../services.ts"
import { isCrossSite, problem, webPrincipal } from "./middleware.ts"

/** How recent a sign-in has to be before the account's most serious changes go through. */
export const STEP_UP_MAX_AGE = Duration.minutes(10)
const MAX_AGE_SECONDS = Duration.toSeconds(STEP_UP_MAX_AGE)

/**
 * Why the learner has to sign in again: minting a token, deleting the account, changing their model key, or letting an
 * agent manage their account. The settings page says which.
 */
export const StepUpReason = Schema.Literals(["token", "delete", "key", "manage"])
export type StepUpReason = typeof StepUpReason.Type

export class StepUpRequired extends Schema.TaggedError<StepUpRequired, { readonly brand: unique symbol }>()(
  "StepUpRequired",
  { reason: StepUpReason }
) {
  override get message() {
    return "Sign in again to do this: it needs a sign-in from the last 10 minutes."
  }
}

/** What the page gets when it has to ask for a fresh sign-in: 403 with `step_up_required` and how fresh. */
export const stepUpResponse = ({ reason }: StepUpRequired) =>
  HttpServerResponse.jsonUnsafe(
    { error: "step_up_required", reason, maxAgeSeconds: MAX_AGE_SECONDS },
    { status: 403, headers: { "cache-control": "no-store" } }
  )

/**
 * When the browser's sign-in session began. A new sign-in is a new session, so this is the time of the last sign-in,
 * however long the session has been kept alive since.
 *
 * @effect-expect-leaking HttpServerRequest
 */
export class WebSessions extends Context.Service<
  WebSessions,
  {
    readonly startedAt: Effect.Effect<Option.Option<DateTime.Utc>, never, HttpServerRequest.HttpServerRequest>
  }
>()("@tutor/api/auth/stepUp/WebSessions") {
  /**
   * Over Better Auth's `getSession`: its session's `createdAt`. A session that can't be read is no session, so the
   * guard refuses.
   */
  static readonly fromSession = <E>(
    getSession: (headers: Headers) => Effect.Effect<{ readonly session: { readonly createdAt: unknown } } | null, E>
  ) =>
    WebSessions.of({
      startedAt: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => new Headers(headers)).pipe(
        Effect.flatMap(getSession),
        Effect.map((found) =>
          found !== null && (Predicate.isDate(found.session.createdAt) || Predicate.isString(found.session.createdAt))
            ? DateTime.make(found.session.createdAt)
            : Option.none()
        ),
        Effect.orElseSucceed(() => Option.none<DateTime.Utc>())
      )
    })
}

/** Lets the account's most serious changes through only after a sign-in in the last {@link STEP_UP_MAX_AGE}. */
export class StepUpGuard extends Context.Service<
  StepUpGuard,
  {
    readonly require: (reason: StepUpReason) => Effect.Effect<void, StepUpRequired, HttpServerRequest.HttpServerRequest>
  }
>()("@tutor/api/auth/stepUp/StepUpGuard") {
  static readonly layer = Layer.effect(
    StepUpGuard,
    Effect.map(WebSessions, (sessions) =>
      StepUpGuard.of({
        require: Effect.fn("StepUpGuard.require")(function* (reason: StepUpReason) {
          const started = yield* sessions.startedAt
          const now = yield* DateTime.now
          // A session from the future is a clock gone wrong, and counts as no sign-in at all.
          const fresh = Option.exists(
            started,
            (at) =>
              !DateTime.isGreaterThan(at, now) &&
              Duration.isLessThanOrEqualTo(DateTime.distance(at, now), STEP_UP_MAX_AGE)
          )
          if (!fresh) return yield* new StepUpRequired({ reason })
        })
      })
    )
  )
}

/** Runs the route's answer only after a fresh sign-in; otherwise answers {@link stepUpResponse}. */
export const withStepUp =
  (reason: StepUpReason) =>
  <E, R>(answer: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
    Effect.flatMap(StepUpGuard, (guard) => guard.require(reason)).pipe(
      Effect.matchEffect({ onFailure: (refused) => Effect.succeed(stepUpResponse(refused)), onSuccess: () => answer })
    )

/**
 * The signed-in learner behind a call from the tutor's own pages, or the answer to give instead: 403 for a call from
 * another site, which the sign-in cookie doesn't count for, and 401 for nobody signed in.
 */
export const webCaller = Effect.gen(function* () {
  if (isCrossSite(yield* HttpServerRequest.HttpServerRequest)) {
    return Result.fail(problem(403, "cross_origin", "This call didn't come from the tutor's own pages."))
  }
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user)) return Result.fail(problem(401, "signed_out", "Sign in to change your account."))
  return Result.succeed({ user: user.value, principal: yield* webPrincipal(user.value) })
})
