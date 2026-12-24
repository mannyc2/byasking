import { DateTime, Duration, Effect } from "effect"
import { STEP_UP_MAX_AGE, type StepUpReason, StepUpRequired } from "@tutor/core"

const maxAgeSeconds = Duration.toSeconds(STEP_UP_MAX_AGE)

/** Goes on only after a sign-in in the last {@link STEP_UP_MAX_AGE}, made at `signedInAt`. */
export const requireRecent = Effect.fn("requireRecent")(function* (signedInAt: DateTime.Utc, reason: StepUpReason) {
  const now = yield* DateTime.now
  // A sign-in from the future is a clock gone wrong, and counts as none.
  const fresh =
    !DateTime.isGreaterThan(signedInAt, now) &&
    Duration.isLessThanOrEqualTo(DateTime.distance(signedInAt, now), STEP_UP_MAX_AGE)
  if (!fresh) return yield* new StepUpRequired({ reason, maxAgeSeconds })
})
