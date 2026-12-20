import { Context, DateTime, Effect, Layer, Option } from "effect"
import { type DbError } from "./db/client.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"

const never = DateTime.makeUnsafe(0)

/**
 * Decides the learner's one pending review reminder: for the next review due that no reminder has covered yet. Reviews
 * already overdue share a single reminder, so turning nudges on after a break sends one, not one for each review.
 */
export class Reminders extends Context.Service<
  Reminders,
  {
    /** Replaces the pending reminder with the right one for the data as it is now: none at all while nudges are off. */
    readonly reschedule: Effect.Effect<void, DbError>
  }
>()("@tutor/learner-store/reminders") {
  static readonly layer = Layer.effect(
    Reminders,
    Effect.gen(function* () {
      const settings = yield* LearnerSettingsRepo
      const projections = yield* ProjectionStore
      const outbox = yield* OutboxRepo

      const reschedule = Effect.gen(function* () {
        const { learnerId, nudgesEnabled } = yield* settings.getSettings
        if (!nudgesEnabled) return yield* outbox.cancelReminders
        const covered = Option.getOrElse(yield* outbox.lastReminded, () => never)
        const next = yield* projections.nextDueAt(covered)
        if (Option.isNone(next)) return yield* outbox.cancelReminders
        const due = yield* projections.dueBy(DateTime.max(next.value, yield* DateTime.now))
        const dueAt = Option.getOrElse(due.latest, () => next.value)
        yield* outbox.scheduleReminder({
          _tag: "ReviewDue",
          dedupeKey: `review:${learnerId}:${DateTime.toEpochMillis(dueAt)}`,
          learnerId,
          dueAt,
          dueCount: due.count
        })
      }).pipe(Effect.withSpan("Reminders.reschedule"))

      return Reminders.of({ reschedule })
    })
  )
}
