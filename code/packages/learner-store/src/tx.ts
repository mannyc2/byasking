import { Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import {
  type CourseId,
  type EventId,
  type EventRecord,
  IdempotencyConflict,
  type LearnerProjection,
  project,
  type QuotaExceeded,
  type RateLimited,
  type SkillState,
  type TutorEvent
} from "@tutor/domain"
import { LearnerChange, type LearnerSnapshot, type Principal } from "@tutor/core"
import { ReviewScheduler } from "@tutor/scheduler"
import { type DbError, LearnerDb } from "./db/client.ts"
import { checkQuota, LearnerLimits } from "./limits.ts"
import { EventJournal } from "./repos/events.ts"
import { IdempotencyRepo } from "./repos/idempotency.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { RateGate } from "./repos/rateGate.ts"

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

const earliestDue = (skills: Iterable<SkillState>): Option.Option<DateTime.Utc> => {
  let best: DateTime.Utc | null = null
  for (const s of skills) {
    if (s.card.due !== null && (best === null || DateTime.isLessThan(s.card.due, best))) best = s.card.due
  }
  return Option.fromNullishOr(best)
}

/**
 * The learner's one atomic write boundary. In a single transaction: replay or refuse a reused key, take from the rate
 * buckets, decide on the current projection, check quotas, apply the change, re-project touched courses, enqueue
 * analytics facts and review reminders, and record the answer for retries. Any failure rolls all of it back.
 */
export class LearnerTx extends Context.Service<
  LearnerTx,
  {
    readonly read: (principal: Principal) => Effect.Effect<LearnerSnapshot, DbError>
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

      const buildContext = (
        principal: Principal,
        records: ReadonlyArray<EventRecord>,
        settings: { readonly timeZone: string; readonly nudgesEnabled: boolean },
        now: DateTime.Utc
      ): WriteContext => {
        const projection = project(records, { schedule: scheduler.next, defaultTimeZone: settings.timeZone })
        const seq = records.at(-1)?.seq ?? 0
        const actor = { client: principal.client, tokenId: principal.tokenId, agent: principal.agent }
        const snapshot: LearnerSnapshot = {
          projection,
          records,
          settings: { timeZone: settings.timeZone, nudgesEnabled: settings.nudgesEnabled },
          actor,
          now
        }
        return { projection, records, seq, now, timeZone: settings.timeZone, snapshot }
      }

      const remind = Effect.fnUntraced(function* (learnerId: Principal["learnerId"], after: LearnerProjection) {
        const skills = Array.from(HashMap.values(after.skills))
        const due = earliestDue(skills)
        if (Option.isNone(due)) return yield* outbox.cancelReminders
        const dueCount = skills.filter(
          (s) => s.card.due !== null && !DateTime.isGreaterThan(s.card.due, due.value)
        ).length
        yield* outbox.scheduleReminder({
          _tag: "ReviewDue",
          dedupeKey: `review:${learnerId}:${DateTime.toEpochMillis(due.value)}`,
          learnerId,
          dueAt: due.value,
          dueCount
        })
      })

      const read = Effect.fn("LearnerTx.read")(function* (principal: Principal) {
        const settings = yield* settingsRepo.getSettings
        const records = yield* journal.readAll
        const now = yield* DateTime.now
        return buildContext(principal, records, settings, now).snapshot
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
              const enrolled = change.events.flatMap((e) => (e._tag === "Enrolled" ? [e] : []))
              const counters = yield* settingsRepo.counters
              const quota =
                checkQuota("events", counters.events, change.events.length, limits.maxEvents) ??
                checkQuota("enrolments", counters.enrolments, enrolled.length, limits.maxEnrolments) ??
                checkQuota(
                  "skills",
                  counters.skills,
                  enrolled.reduce((n, e) => n + e.skills.length, 0),
                  limits.maxSkills
                )
              if (quota !== null) return yield* quota

              appended = yield* journal.append({
                eventId: key,
                actor: { client: principal.client, tokenId: principal.tokenId, agent: principal.agent },
                occurredAt: now,
                events: change.events
              })
              after =
                appended.length === 0 ? before : buildContext(principal, [...beforeRecords, ...appended], settings, now)
              const courses = new Set(appended.map((r) => r.event.courseId))
              yield* projections.persist(after.projection, courses)
              yield* outbox.enqueueFacts(settings.learnerId, appended)
              if (settings.nudgesEnabled && courses.size > 0) yield* remind(settings.learnerId, after.projection)
              yield* settingsRepo.addCounts({
                events: appended.length,
                enrolments: enrolled.length,
                skills: enrolled.reduce((n, e) => n + e.skills.length, 0)
              })
            } else {
              forgotCourse = Option.some(change.courseId)
              yield* journal.forgetCourse(change.courseId)
              yield* projections.forgetCourse(change.courseId)
              const remaining = yield* journal.readAll
              after = buildContext(principal, remaining, settings, now)
              yield* settingsRepo.setCounts({
                events: remaining.length,
                enrolments: HashMap.size(after.projection.courses),
                skills: HashMap.size(after.projection.skills)
              })
              if (settings.nudgesEnabled) yield* remind(settings.learnerId, after.projection)
            }

            const output = decision.respond(after, appended)
            const result = yield* Schema.encodeEffect(request.output)(output).pipe(Effect.orDie)
            yield* idempotency.save({ key, tool, argsHash, result })
            return { output, replayed: false, appended, forgotCourse, seq: after.seq }
          })
        ).pipe(Effect.withSpan("LearnerTx.write", { attributes: { tool: request.tool } }))

      return LearnerTx.of({ read, write })
    })
  )
}
