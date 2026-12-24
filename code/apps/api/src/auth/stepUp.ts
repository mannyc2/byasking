import { Context, DateTime, Duration, Effect, Option, Predicate } from "effect"
import { HttpServerRequest } from "effect/http"
import { STEP_UP_MAX_AGE, type StepUpReason, StepUpRequired } from "@tutor/core"

const maxAgeSeconds = Duration.toSeconds(STEP_UP_MAX_AGE)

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

/** Goes on only after a sign-in in the last {@link STEP_UP_MAX_AGE}, made at `startedAt`. None is no sign-in at all. */
export const requireRecent = Effect.fn("requireRecent")(function* (
  startedAt: Option.Option<DateTime.Utc>,
  reason: StepUpReason
) {
  const now = yield* DateTime.now
  // A sign-in from the future is a clock gone wrong, and counts as none.
  const fresh = Option.exists(
    startedAt,
    (at) =>
      !DateTime.isGreaterThan(at, now) && Duration.isLessThanOrEqualTo(DateTime.distance(at, now), STEP_UP_MAX_AGE)
  )
  if (!fresh) return yield* new StepUpRequired({ reason, maxAgeSeconds })
})
