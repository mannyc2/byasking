import { Context, DateTime, Effect, Layer, Schema } from "effect"
import { and, asc, desc, eq, gt, sql } from "drizzle-orm"
import {
  Actor,
  type CourseId,
  EVENT_SCHEMA_VERSION,
  type EventId,
  EventRecord,
  type LearnerProjection,
  project,
  type RuleSet,
  type SkillId,
  TutorEvent
} from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { events } from "../db/schema.ts"
import { insertsOf } from "../db/statements.ts"

export interface AppendInput {
  /** The write's idempotency key; each event of the write is one part under it. */
  readonly eventId: EventId
  readonly actor: Actor
  readonly occurredAt: DateTime.Utc
  readonly events: ReadonlyArray<TutorEvent>
}

const encodeEvent = Schema.encodeSync(TutorEvent)
const encodeActor = Schema.encodeSync(Actor)
const decodeRecord = Schema.decodeUnknownSync(EventRecord)

const toRecord = (row: typeof events.$inferSelect): EventRecord =>
  decodeRecord({
    seq: row.seq,
    eventId: row.eventId,
    schemaVersion: row.schemaVersion,
    occurredAt: row.occurredAt,
    recordedAt: row.recordedAt,
    actor: row.actor,
    event: row.data
  })

/**
 * The learner's append-only event log. Appends run inside the caller's transaction (LearnerTx), so the log, the
 * projection, the outbox and the idempotency record commit together or not at all.
 */
export class EventJournal extends Context.Service<
  EventJournal,
  {
    readonly append: (input: AppendInput) => Effect.Effect<ReadonlyArray<EventRecord>, DbError>
    readonly readAll: Effect.Effect<ReadonlyArray<EventRecord>, DbError>
    /** At most `limit` events after `afterSeq`, by seq. */
    readonly readAfter: (afterSeq: number, limit: number) => Effect.Effect<ReadonlyArray<EventRecord>, DbError>
    readonly readBySkill: (courseId: CourseId, skillId: SkillId) => Effect.Effect<ReadonlyArray<EventRecord>, DbError>
    readonly hasEvent: (eventId: EventId) => Effect.Effect<boolean, DbError>
    readonly lastSeq: Effect.Effect<number, DbError>
    /** Erases every event for a course, returning how many rows were removed. */
    readonly forgetCourse: (courseId: CourseId) => Effect.Effect<number, DbError>
    /** Folds the whole log into the projection. */
    readonly replay: (rules: RuleSet) => Effect.Effect<LearnerProjection, DbError>
  }
>()("@tutor/learner-store/repos/events/EventJournal") {
  static readonly layer = Layer.effect(
    EventJournal,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const append = Effect.fn("EventJournal.append")(function* (input: AppendInput) {
        const at = DateTime.toEpochMillis(input.occurredAt)
        const actor = encodeActor(input.actor)
        const rows = input.events.map((event, part) => ({
          eventId: input.eventId,
          part,
          schemaVersion: EVENT_SCHEMA_VERSION,
          occurredAt: at,
          recordedAt: at,
          actor,
          type: event._tag,
          data: encodeEvent(event)
        }))
        const stored = yield* Effect.forEach(
          insertsOf(events, rows),
          (some) => db.insert(events).values(some).returning(),
          { concurrency: 1 }
        )
        return stored
          .flat()
          .map(toRecord)
          .sort((a, b) => a.seq - b.seq)
      })

      const readAll = db
        .select()
        .from(events)
        .orderBy(asc(events.seq))
        .pipe(
          Effect.map((rows) => rows.map(toRecord)),
          Effect.withSpan("EventJournal.readAll")
        )

      const readAfter = Effect.fn("EventJournal.readAfter")(function* (afterSeq: number, limit: number) {
        const rows = yield* db
          .select()
          .from(events)
          .where(gt(events.seq, afterSeq))
          .orderBy(asc(events.seq))
          .limit(limit)
        return rows.map(toRecord)
      })

      const readBySkill = Effect.fn("EventJournal.readBySkill")(function* (courseId: CourseId, skillId: SkillId) {
        const rows = yield* db
          .select()
          .from(events)
          .where(
            and(
              sql`json_extract(${events.data}, '$.courseId') = ${courseId}`,
              sql`json_extract(${events.data}, '$.skillId') = ${skillId}`
            )
          )
          .orderBy(asc(events.seq))
        return rows.map(toRecord)
      })

      const hasEvent = Effect.fn("EventJournal.hasEvent")(function* (eventId: EventId) {
        const rows = yield* db.select({ seq: events.seq }).from(events).where(eq(events.eventId, eventId)).limit(1)
        return rows.length > 0
      })

      const lastSeq = db
        .select({ seq: events.seq })
        .from(events)
        .orderBy(desc(events.seq))
        .limit(1)
        .pipe(Effect.map((rows) => rows[0]?.seq ?? 0))

      const forgetCourse = Effect.fn("EventJournal.forgetCourse")(function* (courseId: CourseId) {
        const gone = yield* db
          .delete(events)
          .where(sql`json_extract(${events.data}, '$.courseId') = ${courseId}`)
          .returning({ seq: events.seq })
        return gone.length
      })

      const replay = Effect.fn("EventJournal.replay")(function* (rules: RuleSet) {
        return project(yield* readAll, rules)
      })

      return EventJournal.of({ append, readAll, readAfter, readBySkill, hasEvent, lastSeq, forgetCourse, replay })
    })
  )
}
