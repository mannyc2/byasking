import { Context, DateTime, Duration, Effect, Layer, Option } from "effect"
import { SecureRandom } from "effect/crypto"
import { Hex } from "effect/encoding"
import { and, asc, eq, isNotNull, lte, sql } from "drizzle-orm"
import { LearnerId } from "@tutor/domain"
import type { Jurisdiction } from "@tutor/core"
import { AuthDb, type AuthDbError } from "./db/client.ts"
import { learnerAlarms, learners, tombstones } from "./db/schema.ts"

export interface LearnerDirectoryRow {
  readonly learnerId: LearnerId
  readonly userId: string
  readonly jurisdiction: Jurisdiction
  readonly status: "active" | "deleting"
  readonly createdAt: DateTime.Utc
  readonly deleteAfter: Option.Option<DateTime.Utc>
}

export type AlarmReason = typeof learnerAlarms.$inferSelect.reason

/** When a learner's object next needs waking, kept so a sweep can wake objects whose own alarm was lost. */
export interface LearnerAlarm {
  readonly learnerId: LearnerId
  readonly jurisdiction: Jurisdiction
  readonly nextAt: DateTime.Utc
  readonly reason: AlarmReason
}

/** An alarm write within this of the stored time is skipped, so a busy learner doesn't write D1 on every call. */
export const ALARM_THROTTLE = Duration.minutes(15)
/** How long a deletion can be undone. */
export const DELETION_GRACE = Duration.days(30)

const toRow = (r: typeof learners.$inferSelect): LearnerDirectoryRow => ({
  learnerId: LearnerId.make(r.learnerId),
  userId: r.userId,
  jurisdiction: r.jurisdiction,
  status: r.status,
  createdAt: DateTime.makeUnsafe(r.createdAt),
  deleteAfter: Option.map(Option.fromNullishOr(r.deleteAfter), DateTime.makeUnsafe)
})

const nowMs = Effect.map(DateTime.now, DateTime.toEpochMillis)

/**
 * The global directory: users to learners, deletion grace, wake-up times and tombstones. Every read goes to D1 on
 * purpose: none of this is cached in the isolate, so a deletion or tombstone takes effect on the next request.
 */
export class AccountDirectory extends Context.Service<
  AccountDirectory,
  {
    /** The user's learner, created on first sign-in. Two racing sign-ins get the same learner. */
    readonly ensureLearner: (input: {
      readonly userId: string
      readonly jurisdiction: Jurisdiction
    }) => Effect.Effect<LearnerDirectoryRow, AuthDbError>
    readonly findByUserId: (userId: string) => Effect.Effect<Option.Option<LearnerDirectoryRow>, AuthDbError>
    readonly findByLearnerId: (learnerId: LearnerId) => Effect.Effect<Option.Option<LearnerDirectoryRow>, AuthDbError>
    /** Starts the grace period; none for an unknown learner. */
    readonly scheduleDeletion: (
      learnerId: LearnerId,
      grace?: Duration.Duration
    ) => Effect.Effect<Option.Option<LearnerDirectoryRow>, AuthDbError>
    readonly undoDeletion: (learnerId: LearnerId) => Effect.Effect<Option.Option<LearnerDirectoryRow>, AuthDbError>
    /** Learners whose grace has run out, oldest first. */
    readonly listDueDeletions: (limit: number) => Effect.Effect<ReadonlyArray<LearnerDirectoryRow>, AuthDbError>
    /** Records the next wake-up. Returns false when the write was skipped as within {@link ALARM_THROTTLE}. */
    readonly upsertAlarm: (alarm: LearnerAlarm) => Effect.Effect<boolean, AuthDbError>
    readonly clearAlarm: (learnerId: LearnerId) => Effect.Effect<void, AuthDbError>
    /** Alarms due now, earliest first. */
    readonly listDueAlarms: (limit: number) => Effect.Effect<ReadonlyArray<LearnerAlarm>, AuthDbError>
    /** Removes the learner from the directory and leaves a tombstone, in one atomic batch. */
    readonly recordTombstone: (input: {
      readonly learnerId: LearnerId
      readonly jurisdiction: Jurisdiction
      readonly purgeAfter: Duration.Duration
    }) => Effect.Effect<void, AuthDbError>
    readonly isTombstoned: (learnerId: LearnerId) => Effect.Effect<boolean, AuthDbError>
  }
>()("@tutor/auth/AccountDirectory") {
  static readonly layer = Layer.effect(
    AccountDirectory,
    Effect.gen(function* () {
      const { batch, db } = yield* AuthDb
      const random = yield* SecureRandom.SecureRandom

      const findBy = (where: ReturnType<typeof eq>) =>
        db
          .select()
          .from(learners)
          .where(where)
          .limit(1)
          .pipe(Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), toRow)))

      const findByUserId = Effect.fn("AccountDirectory.findByUserId")(function* (userId: string) {
        return yield* findBy(eq(learners.userId, userId))
      })
      const findByLearnerId = Effect.fn("AccountDirectory.findByLearnerId")(function* (learnerId: LearnerId) {
        return yield* findBy(eq(learners.learnerId, learnerId))
      })

      const ensureLearner = Effect.fn("AccountDirectory.ensureLearner")(function* (input: {
        readonly userId: string
        readonly jurisdiction: Jurisdiction
      }) {
        const learnerId = `lrn_${Hex.encode(yield* random.randomBytes(16))}`
        const inserted = yield* db
          .insert(learners)
          .values({ learnerId, userId: input.userId, jurisdiction: input.jurisdiction, createdAt: yield* nowMs })
          .onConflictDoNothing({ target: learners.userId })
          .returning()
        const row = inserted[0]
        if (row !== undefined) return toRow(row)
        const existing = yield* findByUserId(input.userId)
        if (Option.isNone(existing)) return yield* Effect.die(`User ${input.userId} has no learner after an insert`)
        return existing.value
      })

      const setDeletion = (learnerId: LearnerId, status: "active" | "deleting", deleteAfter: number | null) =>
        db
          .update(learners)
          .set({ status, deleteAfter })
          .where(eq(learners.learnerId, learnerId))
          .returning()
          .pipe(Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), toRow)))

      const scheduleDeletion = Effect.fn("AccountDirectory.scheduleDeletion")(function* (
        learnerId: LearnerId,
        grace: Duration.Duration = DELETION_GRACE
      ) {
        return yield* setDeletion(learnerId, "deleting", (yield* nowMs) + Duration.toMillis(grace))
      })
      const undoDeletion = Effect.fn("AccountDirectory.undoDeletion")(function* (learnerId: LearnerId) {
        return yield* setDeletion(learnerId, "active", null)
      })

      const listDueDeletions = Effect.fn("AccountDirectory.listDueDeletions")(function* (limit: number) {
        const rows = yield* db
          .select()
          .from(learners)
          .where(and(isNotNull(learners.deleteAfter), lte(learners.deleteAfter, yield* nowMs)))
          .orderBy(asc(learners.deleteAfter))
          .limit(limit)
        return rows.map(toRow)
      })

      const upsertAlarm = Effect.fn("AccountDirectory.upsertAlarm")(function* (alarm: LearnerAlarm) {
        const throttle = Duration.toMillis(ALARM_THROTTLE)
        const written = yield* db
          .insert(learnerAlarms)
          .values({
            learnerId: alarm.learnerId,
            jurisdiction: alarm.jurisdiction,
            nextAt: DateTime.toEpochMillis(alarm.nextAt),
            reason: alarm.reason,
            updatedAt: yield* nowMs
          })
          .onConflictDoUpdate({
            target: learnerAlarms.learnerId,
            set: { nextAt: sql`excluded.next_at`, reason: sql`excluded.reason`, updatedAt: sql`excluded.updated_at` },
            setWhere: sql`abs(${learnerAlarms.nextAt} - excluded.next_at) >= ${throttle}
              OR ${learnerAlarms.reason} <> excluded.reason`
          })
          .returning({ learnerId: learnerAlarms.learnerId })
        return written.length > 0
      })

      const clearAlarm = Effect.fn("AccountDirectory.clearAlarm")(function* (learnerId: LearnerId) {
        yield* db.delete(learnerAlarms).where(eq(learnerAlarms.learnerId, learnerId))
      })

      const listDueAlarms = Effect.fn("AccountDirectory.listDueAlarms")(function* (limit: number) {
        const rows = yield* db
          .select()
          .from(learnerAlarms)
          .where(lte(learnerAlarms.nextAt, yield* nowMs))
          .orderBy(asc(learnerAlarms.nextAt), asc(learnerAlarms.learnerId))
          .limit(limit)
        return rows.map((r): LearnerAlarm => ({
          learnerId: LearnerId.make(r.learnerId),
          jurisdiction: r.jurisdiction,
          nextAt: DateTime.makeUnsafe(r.nextAt),
          reason: r.reason
        }))
      })

      const recordTombstone = Effect.fn("AccountDirectory.recordTombstone")(function* (input: {
        readonly learnerId: LearnerId
        readonly jurisdiction: Jurisdiction
        readonly purgeAfter: Duration.Duration
      }) {
        const now = yield* nowMs
        yield* batch([
          db
            .insert(tombstones)
            .values({
              learnerId: input.learnerId,
              jurisdiction: input.jurisdiction,
              deletedAt: now,
              purgeAfter: now + Duration.toMillis(input.purgeAfter)
            })
            .onConflictDoNothing(),
          db.delete(learnerAlarms).where(eq(learnerAlarms.learnerId, input.learnerId)),
          db.delete(learners).where(eq(learners.learnerId, input.learnerId))
        ])
      })

      const isTombstoned = Effect.fn("AccountDirectory.isTombstoned")(function* (learnerId: LearnerId) {
        const rows = yield* db
          .select({ learnerId: tombstones.learnerId })
          .from(tombstones)
          .where(eq(tombstones.learnerId, learnerId))
          .limit(1)
        return rows.length > 0
      })

      return AccountDirectory.of({
        ensureLearner,
        findByUserId,
        findByLearnerId,
        scheduleDeletion,
        undoDeletion,
        listDueDeletions,
        upsertAlarm,
        clearAlarm,
        listDueAlarms,
        recordTombstone,
        isTombstoned
      })
    })
  )
}
