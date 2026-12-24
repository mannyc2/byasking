import { Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import {
  type CourseId,
  type EventId,
  type EventRecord,
  findSkill,
  IdempotencyConflict,
  type LearnerProjection,
  project,
  PROJECTION_VERSION,
  QuotaExceeded,
  RateLimited,
  type TutorEvent,
  WriteRefused
} from "@tutor/domain"
import { LearnerChange, type LearnerSnapshot, type Principal } from "@tutor/core"
import { ReviewScheduler } from "@tutor/scheduler"
import { type DbError, dieOnDbError, LearnerDb } from "./db/client.ts"
import { withEditedMaps } from "./editedMaps.ts"
import { checkQuota, LearnerLimits } from "./limits.ts"
import { Reminders } from "./reminders.ts"
import { EventJournal } from "./repos/events.ts"
import { IdempotencyRepo } from "./repos/idempotency.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { RateGate } from "./repos/rateGate.ts"
import { TranscriptRepo } from "./repos/transcripts.ts"

/** What a decision sees: the projection and log before the write, the time, and the learner's time zone. */
export interface WriteContext {
  readonly projection: LearnerProjection
  readonly records: ReadonlyArray<EventRecord>
  readonly seq: number
  readonly now: DateTime.Utc
  readonly timeZone: string
  readonly snapshot: LearnerSnapshot
}

export interface Decision<A> {
  readonly events?: ReadonlyArray<TutorEvent>
  readonly change?: LearnerChange
  /** The write's answer, from the state after its change. */
  readonly respond: (after: WriteContext, appended: ReadonlyArray<EventRecord>) => A
}

export interface WriteRequest<A, I> {
  readonly principal: Principal
  /** The caller's event id: the write's idempotency key. */
  readonly key: EventId
  readonly tool: string
  /** The encoded arguments, hashed to tell a retry from a conflicting reuse of the key. */
  readonly args: unknown
  /** Encodes the answer for its retries, and decodes it when one comes. */
  readonly output: Schema.Codec<A, I>
}

export interface WriteResult<A> {
  readonly output: A
  readonly replayed: boolean
  readonly appended: ReadonlyArray<EventRecord>
  readonly forgotCourse: Option.Option<CourseId>
  readonly seq: number
}

export type WriteError = DbError | IdempotencyConflict | RateLimited | QuotaExceeded

/** Settles a write for a port: storage failures die, and what the write boundary refuses is a `WriteRefused`. */
export const refusing = <A, E, R>(write: Effect.Effect<A, E | WriteError, R>): Effect.Effect<A, E | WriteRefused, R> =>
  Effect.mapError(dieOnDbError(write), (error) =>
    error instanceof IdempotencyConflict || error instanceof RateLimited || error instanceof QuotaExceeded
      ? new WriteRefused({ reason: error })
      : error
  )

/** The part of the log a read looks at. Most look at none of it: the projection answers them. */
export type LogRead = Effect.Effect<ReadonlyArray<EventRecord>, DbError>

/** A snapshot whose read never asked for the log. Looking at it anyway is a bug, not an empty log. */
const withoutLog = (snapshot: Omit<LearnerSnapshot, "records">): LearnerSnapshot => ({
  ...snapshot,
  get records(): never {
    throw new Error("This read was given no events: pass LearnerTx.read the part of the log it needs.")
  }
})

/**
 * The learner's reads, and their one atomic write boundary. A read is answered from the projection tables, without
 * replaying the log. In a single transaction, a write replays or refuses a reused key, takes from the rate buckets, decides on the
 * current projection, checks quotas, applies the change, saves what it moved in the projection, enqueues analytics
 * facts and review reminders, and records the answer for retries. Any failure rolls all of it back.
 */
export class LearnerTx extends Context.Service<
  LearnerTx,
  {
    /** The learner's data now. `log` fetches the events the caller reads, if it reads any. */
    readonly read: (principal: Principal, log?: LogRead) => Effect.Effect<LearnerSnapshot, DbError>
    /** Rebuilds the projection tables from the log if another version of the fold saved them. Says whether it did. */
    readonly refresh: Effect.Effect<boolean, DbError>
    /** Rebuilds the projection tables from the log: for a change the fold depends on, such as the time zone. */
    readonly rebuild: Effect.Effect<void, DbError>
    readonly write: <A, I, E, R>(
      request: WriteRequest<A, I>,
      decide: (context: WriteContext) => Effect.Effect<Decision<A>, E, R>
    ) => Effect.Effect<WriteResult<A>, E | WriteError, R>
  }
>()("@tutor/learner-store/tx/LearnerTx") {
  static readonly layer = Layer.effect(
    LearnerTx,
    Effect.gen(function* () {
      const { transaction } = yield* LearnerDb
      const scheduler = yield* ReviewScheduler
      const idempotency = yield* IdempotencyRepo
      const gate = yield* RateGate
      const settingsRepo = yield* LearnerSettingsRepo
      const journal = yield* EventJournal
      const projections = yield* ProjectionStore
      const outbox = yield* OutboxRepo
      const reminders = yield* Reminders
      const transcripts = yield* TranscriptRepo

      const rulesFor = (timeZone: string) => ({ schedule: scheduler.next, defaultTimeZone: timeZone })
      const actorOf = ({ agent, client, tokenId }: Principal) => ({ client, tokenId, agent })

      const buildContext = (
        principal: Principal,
        records: ReadonlyArray<EventRecord>,
        settings: { readonly timeZone: string; readonly nudgesEnabled: boolean },
        now: DateTime.Utc
      ): WriteContext => {
        const projection = withEditedMaps(project(records, rulesFor(settings.timeZone)), records)
        const seq = records.at(-1)?.seq ?? 0
        const snapshot: LearnerSnapshot = {
          projection,
          records,
          settings: { timeZone: settings.timeZone, nudgesEnabled: settings.nudgesEnabled },
          actor: actorOf(principal),
          now
        }
        return { projection, records, seq, now, timeZone: settings.timeZone, snapshot }
      }

      const rebuild = transaction(
        Effect.gen(function* () {
          const { timeZone } = yield* settingsRepo.getSettings
          const records = yield* journal.readAll
          yield* projections.replace(withEditedMaps(project(records, rulesFor(timeZone)), records))
          yield* settingsRepo.setProjectionVersion(PROJECTION_VERSION)
          yield* reminders.reschedule
        })
      ).pipe(Effect.withSpan("LearnerTx.rebuild"))

      const refresh = Effect.gen(function* () {
        const { projectionVersion } = yield* settingsRepo.getSettings
        if (projectionVersion === PROJECTION_VERSION) return false
        yield* rebuild
        return true
      })

      const read = Effect.fn("LearnerTx.read")(function* (principal: Principal, log?: LogRead) {
        const { nudgesEnabled, projectionVersion, timeZone } = yield* settingsRepo.getSettings
        if (projectionVersion !== PROJECTION_VERSION) yield* rebuild
        const snapshot = {
          projection: yield* projections.load,
          settings: { timeZone, nudgesEnabled },
          actor: actorOf(principal),
          now: yield* DateTime.now
        }
        return log === undefined ? withoutLog(snapshot) : { ...snapshot, records: yield* log }
      })

      const write = <A, I, E, R>(
        request: WriteRequest<A, I>,
        decide: (context: WriteContext) => Effect.Effect<Decision<A>, E, R>
      ): Effect.Effect<WriteResult<A>, E | WriteError, R> =>
        transaction(
          Effect.gen(function* () {
            const { key, principal, tool } = request
            const argsHash = yield* idempotency.argsHash(tool, request.args)
            const seen = yield* idempotency.lookup({ key, tool, argsHash })
            if (Option.isSome(seen)) {
              const output = yield* Schema.decodeUnknownEffect(request.output)(seen.value).pipe(Effect.orDie)
              return { output, replayed: true, appended: [], forgotCourse: Option.none(), seq: yield* journal.lastSeq }
            }
            // An event id older than the idempotency window still can't be appended twice.
            if (yield* journal.hasEvent(key)) return yield* new IdempotencyConflict({ key })
            yield* idempotency.prune

            const limits = yield* LearnerLimits
            yield* gate.take(`token:${principal.tokenId}`, limits.writesPerToken)
            yield* gate.take("learner", limits.writesPerLearner)

            const settings = yield* settingsRepo.getSettings
            const beforeRecords = yield* journal.readAll
            const now = yield* DateTime.now
            const before = buildContext(principal, beforeRecords, settings, now)
            const decision = yield* decide(before)
            const change = decision.change ?? LearnerChange.Append({ events: decision.events ?? [] })

            let appended: ReadonlyArray<EventRecord> = []
            let forgotCourse: Option.Option<CourseId> = Option.none()
            let after = before

            if (change._tag === "Append") {
              // Only a course or a skill the learner hasn't had yet counts: an edited map enrols its course again.
              const enrolled = change.events.flatMap((e) =>
                e._tag === "Enrolled" && !HashMap.has(before.projection.courses, e.courseId) ? [e] : []
              )
              const newSkills = change.events.reduce(
                (n, e) =>
                  e._tag === "Enrolled"
                    ? n + e.skills.filter((s) => Option.isNone(findSkill(before.projection, e.courseId, s.id))).length
                    : n,
                0
              )
              const counters = yield* settingsRepo.counters
              const quota =
                checkQuota("events", counters.events, change.events.length, limits.maxEvents) ??
                checkQuota("enrolments", counters.enrolments, enrolled.length, limits.maxEnrolments) ??
                checkQuota("skills", counters.skills, newSkills, limits.maxSkills)
              if (quota !== null) return yield* quota

              appended = yield* journal.append({
                eventId: key,
                actor: actorOf(principal),
                occurredAt: now,
                events: change.events
              })
              after =
                appended.length === 0 ? before : buildContext(principal, [...beforeRecords, ...appended], settings, now)
              yield* projections.persist(
                after.projection,
                appended.map((r) => r.event)
              )
              yield* outbox.enqueueFacts(settings.learnerId, appended)
              yield* settingsRepo.addCounts({ events: appended.length, enrolments: enrolled.length, skills: newSkills })
            } else {
              forgotCourse = Option.some(change.courseId)
              yield* journal.forgetCourse(change.courseId)
              const gone = yield* transcripts.forgetCourse(change.courseId)
              yield* projections.forgetCourse(change.courseId)
              const remaining = yield* journal.readAll
              after = buildContext(principal, remaining, settings, now)
              yield* settingsRepo.setCounts({
                events: remaining.length,
                enrolments: HashMap.size(after.projection.courses),
                skills: HashMap.size(after.projection.skills)
              })
              yield* settingsRepo.addCounts({ turns: -gone.turns, turnBytes: -gone.bytes })
            }
            if (appended.length > 0 || Option.isSome(forgotCourse)) yield* reminders.reschedule

            const output = decision.respond(after, appended)
            const result = yield* Schema.encodeEffect(request.output)(output).pipe(Effect.orDie)
            yield* idempotency.save({ key, tool, argsHash, result })
            return { output, replayed: false, appended, forgotCourse, seq: after.seq }
          })
        ).pipe(Effect.withSpan("LearnerTx.write", { attributes: { tool: request.tool } }))

      return LearnerTx.of({ read, refresh, rebuild, write })
    })
  )
}
