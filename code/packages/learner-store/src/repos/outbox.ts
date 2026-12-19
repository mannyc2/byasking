import { Config, Context, DateTime, Duration, Effect, Layer, Option, Redacted, Schema } from "effect"
import { Mac } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { and, asc, eq, inArray, isNotNull, isNull, lt, lte, min } from "drizzle-orm"
import { AnalyticsFact, CohortId, type EventRecord, type LearnerId, toAnalyticsFact } from "@tutor/domain"
import { ReviewDue } from "@tutor/core"
import { type DbError, LearnerDb } from "../db/client.ts"
import { outbox } from "../db/schema.ts"
import { nowMs, utcOption } from "../db/time.ts"

const utf8 = new TextEncoder()

/**
 * Turns a learner id into the pseudonymous cohort id analytics sees: HMAC-SHA256 under ANALYTICS_KEY, first 16 bytes,
 * base64url. Stable per learner, unlinkable without the key.
 */
export class AnalyticsKey extends Context.Service<
  AnalyticsKey,
  {
    readonly cohortOf: (learnerId: LearnerId) => Effect.Effect<CohortId>
  }
>()("@tutor/learner-store/repos/outbox/AnalyticsKey") {
  static readonly layer = (secret: Redacted.Redacted<string>) =>
    Layer.effect(
      AnalyticsKey,
      Effect.gen(function* () {
        const mac = yield* Mac.Mac
        const key = yield* Mac.key(Mac.hmacSha256, utf8.encode(Redacted.value(secret)))
        return AnalyticsKey.of({
          cohortOf: (learnerId) =>
            mac.sign(key, utf8.encode(learnerId)).pipe(
              Effect.map((tag) => CohortId.make(Base64Url.encode(tag.subarray(0, 16)))),
              Effect.orDie
            )
        })
      })
    )

  static readonly layerConfig = Layer.unwrap(Effect.map(Config.Redacted("ANALYTICS_KEY"), AnalyticsKey.layer))
}

/** A ready row. `dedupeKey` is stable across redeliveries, so a consumer can drop a message it has already seen. */
export type OutboxMessage =
  | { readonly id: number; readonly dedupeKey: string; readonly channel: "notification"; readonly reminder: ReviewDue }
  | { readonly id: number; readonly dedupeKey: string; readonly channel: "analytics"; readonly fact: AnalyticsFact }

/** How long a sent row is kept before {@link OutboxRepo} prunes it. */
export const OUTBOX_RETENTION = Duration.days(1)

const encodeFact = Schema.encodeSync(AnalyticsFact)
const decodeFact = Schema.decodeUnknownSync(AnalyticsFact)
const encodeReminder = Schema.encodeSync(ReviewDue)
const decodeReminder = Schema.decodeUnknownSync(ReviewDue)

const toMessage = (r: typeof outbox.$inferSelect): OutboxMessage =>
  r.channel === "notification"
    ? { id: r.id, dedupeKey: r.dedupeKey, channel: "notification", reminder: decodeReminder(r.payload) }
    : { id: r.id, dedupeKey: r.dedupeKey, channel: "analytics", fact: decodeFact(r.payload) }

/**
 * Work that leaves the object only after its write commits. Rows are enqueued inside the write's transaction and
 * drained from the object's alarm: delivery is at least once, and each row carries a dedupe key for its consumer.
 */
export class OutboxRepo extends Context.Service<
  OutboxRepo,
  {
    /** One pseudonymous fact per event. Returns how many were enqueued. */
    readonly enqueueFacts: (learnerId: LearnerId, records: ReadonlyArray<EventRecord>) => Effect.Effect<number, DbError>
    /** Schedules the learner's next review reminder, replacing any pending one. */
    readonly scheduleReminder: (reminder: ReviewDue) => Effect.Effect<void, DbError>
    readonly cancelReminders: Effect.Effect<void, DbError>
    /** Rows ready to send, oldest first. */
    readonly pending: (limit: number) => Effect.Effect<ReadonlyArray<OutboxMessage>, DbError>
    /**
     * Sends ready rows through `dispatch` and marks them sent once it succeeds. If it fails they stay pending for the
     * next drain; a row already marked is never sent again. Returns how many were sent.
     */
    readonly drain: <E, R>(
      dispatch: (messages: ReadonlyArray<OutboxMessage>) => Effect.Effect<void, E, R>,
      limit: number
    ) => Effect.Effect<number, E | DbError, R>
    /** When the next pending row becomes ready. */
    readonly nextAvailableAt: Effect.Effect<Option.Option<DateTime.Utc>, DbError>
    /** Deletes rows sent more than {@link OUTBOX_RETENTION} ago. Returns how many. */
    readonly prune: Effect.Effect<number, DbError>
  }
>()("@tutor/learner-store/repos/outbox/OutboxRepo") {
  static readonly layer = Layer.effect(
    OutboxRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const analytics = yield* AnalyticsKey

      const enqueueFacts = Effect.fn("OutboxRepo.enqueueFacts")(function* (
        learnerId: LearnerId,
        records: ReadonlyArray<EventRecord>
      ) {
        if (records.length === 0) return 0
        const cohortId = yield* analytics.cohortOf(learnerId)
        const now = yield* nowMs
        const rows = records.map((r) => ({
          channel: "analytics" as const,
          dedupeKey: `fact:${r.seq}`,
          payload: encodeFact(toAnalyticsFact(r, cohortId)),
          availableAt: now,
          createdAt: now
        }))
        const inserted = yield* db.insert(outbox).values(rows).onConflictDoNothing().returning({ id: outbox.id })
        return inserted.length
      })

      const cancelReminders = Effect.asVoid(
        db.delete(outbox).where(and(eq(outbox.channel, "notification"), isNull(outbox.dispatchedAt)))
      ).pipe(Effect.withSpan("OutboxRepo.cancelReminders"))

      const scheduleReminder = Effect.fn("OutboxRepo.scheduleReminder")(function* (reminder: ReviewDue) {
        const payload = encodeReminder(reminder)
        yield* cancelReminders
        yield* db
          .insert(outbox)
          .values({
            channel: "notification",
            dedupeKey: reminder.dedupeKey,
            payload,
            availableAt: DateTime.toEpochMillis(reminder.dueAt),
            createdAt: yield* nowMs
          })
          .onConflictDoNothing()
      })

      const pending = Effect.fn("OutboxRepo.pending")(function* (limit: number) {
        const rows = yield* db
          .select()
          .from(outbox)
          .where(and(isNull(outbox.dispatchedAt), lte(outbox.availableAt, yield* nowMs)))
          .orderBy(asc(outbox.availableAt), asc(outbox.id))
          .limit(limit)
        return rows.map(toMessage)
      })

      const drain = Effect.fn("OutboxRepo.drain")(function* <E, R>(
        dispatch: (messages: ReadonlyArray<OutboxMessage>) => Effect.Effect<void, E, R>,
        limit: number
      ) {
        const ready = yield* pending(limit)
        if (ready.length === 0) return 0
        yield* dispatch(ready)
        const sent = yield* db
          .update(outbox)
          .set({ dispatchedAt: yield* nowMs })
          .where(
            and(
              isNull(outbox.dispatchedAt),
              inArray(
                outbox.id,
                ready.map((m) => m.id)
              )
            )
          )
          .returning({ id: outbox.id })
        return sent.length
      })

      const nextAvailableAt = db
        .select({ next: min(outbox.availableAt) })
        .from(outbox)
        .where(isNull(outbox.dispatchedAt))
        .pipe(
          Effect.map((rows) => utcOption(rows[0]?.next ?? null)),
          Effect.withSpan("OutboxRepo.nextAvailableAt")
        )

      const prune = Effect.gen(function* () {
        const cutoff = (yield* nowMs) - Duration.toMillis(OUTBOX_RETENTION)
        const gone = yield* db
          .delete(outbox)
          .where(and(isNotNull(outbox.dispatchedAt), lt(outbox.dispatchedAt, cutoff)))
          .returning({ id: outbox.id })
        return gone.length
      }).pipe(Effect.withSpan("OutboxRepo.prune"))

      return OutboxRepo.of({ enqueueFacts, scheduleReminder, cancelReminders, pending, drain, nextAvailableAt, prune })
    })
  )
}
