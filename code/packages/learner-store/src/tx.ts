import { Array as Arr, Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import {
  type CourseId,
  type EventId,
  type EventRecord,
  findSkill,
  IdempotencyConflict,
  type LearnerId,
  type LearnerProjection,
  project,
  PROJECTION_VERSION,
  QuotaExceeded,
  RateLimited,
  type TutorEvent,
  WriteRefused
} from "@tutor/domain"
import {
  LearnerChange,
  type LearnerDecision,
  type LearnerRequest,
  type LearnerSnapshot,
  type Principal
} from "@tutor/core"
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

export interface WriteRequest<I, A> extends LearnerRequest<I, A> {
  readonly principal: Principal
}

export interface WriteResult<A> {
  readonly output: A
  readonly replayed: boolean
  /** The courses it changed: none, for a retry or a write with nothing to add. */
  readonly changed: ReadonlyArray<CourseId>
  readonly seq: number
}

type Refusal = IdempotencyConflict | RateLimited | QuotaExceeded
const isRefusal = Schema.is(Schema.Union([IdempotencyConflict, RateLimited, QuotaExceeded]))

/** Settles a write for its caller: storage failures die, and what the write boundary refuses is a `WriteRefused`. */
const refusing = <A, E, R>(write: Effect.Effect<A, E | DbError | Refusal, R>): Effect.Effect<A, E | WriteRefused, R> =>
  Effect.mapError(dieOnDbError(write), (error) => (isRefusal(error) ? new WriteRefused({ reason: error }) : error))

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
    readonly write: <I, A, E, R>(
      request: WriteRequest<I, A>,
      decide: (before: LearnerSnapshot) => Effect.Effect<LearnerDecision<A>, E | DbError | QuotaExceeded, R>
    ) => Effect.Effect<WriteResult<A>, E | WriteRefused, R>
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

      const fold = (records: ReadonlyArray<EventRecord>, timeZone: string) =>
        withEditedMaps(project(records, rulesFor(timeZone)), records)

      const rebuild = transaction(
        Effect.gen(function* () {
          const { timeZone } = yield* settingsRepo.getSettings
          yield* projections.replace(fold(yield* journal.readAll, timeZone))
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

      /** The learner once `records` are their log. The tables are already in step with it. */
      const after = (before: LearnerSnapshot, records: ReadonlyArray<EventRecord>, folded: LearnerProjection) =>
        Effect.map(projections.openSessions, (sessions): LearnerSnapshot => ({
          ...before,
          records,
          projection: { ...folded, sessions }
        }))

      const append = Effect.fnUntraced(function* (
        eventId: EventId,
        learnerId: LearnerId,
        before: LearnerSnapshot,
        events: ReadonlyArray<TutorEvent>
      ) {
        // Only a course or a skill the learner hasn't had yet counts: an edited map enrols its course again.
        const seeds = events.flatMap((e) => (e._tag === "Enrolled" ? [e] : []))
        const added = {
          events: events.length,
          enrolments: seeds.filter((e) => !HashMap.has(before.projection.courses, e.courseId)).length,
          skills: seeds
            .flatMap(({ courseId, skills }) => skills.map(({ id }) => findSkill(before.projection, courseId, id)))
            .filter(Option.isNone).length
        }
        const limits = yield* LearnerLimits
        const used = yield* settingsRepo.counters
        const quota =
          checkQuota("events", used.events, added.events, limits.maxEvents) ??
          checkQuota("enrolments", used.enrolments, added.enrolments, limits.maxEnrolments) ??
          checkQuota("skills", used.skills, added.skills, limits.maxSkills)
        if (quota !== null) return yield* quota
        if (events.length === 0) return before

        const { actor, now, records, settings } = before
        const appended = yield* journal.append({ eventId, actor, occurredAt: now, events })
        const all = [...records, ...appended]
        const folded = fold(all, settings.timeZone)
        yield* projections.persist(folded, events)
        yield* outbox.enqueueFacts(learnerId, appended)
        yield* settingsRepo.addCounts(added)
        return yield* after(before, all, folded)
      })

      const forgetCourse = Effect.fnUntraced(function* (before: LearnerSnapshot, courseId: CourseId) {
        yield* journal.forgetCourse(courseId)
        const gone = yield* transcripts.forgetCourse(courseId)
        yield* projections.forgetCourse(courseId)
        const records = yield* journal.readAll
        const folded = fold(records, before.settings.timeZone)
        yield* settingsRepo.setCounts({
          events: records.length,
          enrolments: HashMap.size(folded.courses),
          skills: HashMap.size(folded.skills)
        })
        yield* settingsRepo.addCounts({ turns: -gone.turns, turnBytes: -gone.bytes })
        return yield* after(before, records, folded)
      })

      const write: LearnerTx["Service"]["write"] = ({ input, operation, output, principal, value }, decide) => {
        const key = value.eventId
        const answers = Schema.toCodecJson(output)
        return Effect.gen(function* () {
          const args = yield* Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(input))(value))
          // Hashed, to tell a retry from another use of the key.
          const argsHash = yield* idempotency.argsHash(operation, args)
          const seen = yield* idempotency.lookup({ key, tool: operation, argsHash })
          if (Option.isSome(seen)) {
            const first = yield* Effect.orDie(Schema.decodeUnknownEffect(answers)(seen.value))
            return { output: first, replayed: true, changed: [], seq: yield* journal.lastSeq }
          }
          // An event id older than the idempotency window still can't be appended twice.
          if (yield* journal.hasEvent(key)) return yield* new IdempotencyConflict({ key })
          yield* idempotency.prune

          const limits = yield* LearnerLimits
          yield* gate.take(`token:${principal.tokenId}`, limits.writesPerToken)
          yield* gate.take("learner", limits.writesPerLearner)

          const { learnerId, nudgesEnabled, timeZone } = yield* settingsRepo.getSettings
          const records = yield* journal.readAll
          const before: LearnerSnapshot = {
            projection: { ...fold(records, timeZone), sessions: yield* projections.openSessions },
            records,
            settings: { timeZone, nudgesEnabled },
            actor: actorOf(principal),
            now: yield* DateTime.now
          }
          const { change, reply } = yield* decide(before)
          const done = yield* LearnerChange.$match(change, {
            Append: ({ events }) => append(key, learnerId, before, events),
            ForgetCourse: ({ courseId }) => forgetCourse(before, courseId)
          })
          const changed = LearnerChange.$match(change, {
            Append: ({ events }) => Arr.dedupe(events.map((e) => e.courseId)),
            ForgetCourse: ({ courseId }) => [courseId]
          })
          if (changed.length > 0) yield* reminders.reschedule

          const answer = reply(done)
          const result = yield* Effect.orDie(Schema.encodeEffect(answers)(answer))
          yield* idempotency.save({ key, tool: operation, argsHash, result })
          return { output: answer, replayed: false, changed, seq: done.records.at(-1)?.seq ?? 0 }
        }).pipe(transaction, refusing, Effect.withSpan("LearnerTx.write", { attributes: { tool: operation } }))
      }

      return LearnerTx.of({ read, refresh, rebuild, write })
    })
  )
}
