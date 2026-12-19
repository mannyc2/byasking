import { Context, DateTime, Effect, Layer, Option, Schema } from "effect"
import { type CourseId, type EventId, IdempotencyConflict, type QuotaExceeded, type RateLimited } from "@tutor/domain"
import { ReviewScheduler } from "@tutor/scheduler"
import { type DbError, LearnerDb } from "./db/client.ts"
import { checkQuota, LearnerLimits } from "./limits.ts"
import { EventJournal } from "./repos/events.ts"
import { IdempotencyRepo } from "./repos/idempotency.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { RateGate } from "./repos/rateGate.ts"
import type { EventRecord, Principal, TutorEvent } from "./v3Bridge.ts"
import { earliestDue, type LearnerProjection, skillsOf } from "./v3BridgeLogic.ts"

/** What a decision sees: the projection before the write, the time, and the learner's time zone. */
export interface WriteContext {
  readonly projection: LearnerProjection
  readonly now: DateTime.Utc
  readonly timeZone: string
}

export interface Decision<A> {
  readonly events: ReadonlyArray<TutorEvent>
  /** The write's answer, from the projection after its events. */
  readonly respond: (after: LearnerProjection, appended: ReadonlyArray<EventRecord>) => A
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
}

export type WriteError = DbError | IdempotencyConflict | RateLimited | QuotaExceeded

/**
 * The learner's one atomic write boundary. In a single transaction: replay or refuse a reused key, take from the rate
 * buckets, decide on the current projection, check quotas, append, re-project the touched courses, enqueue analytics
 * facts and review reminders, and record the answer for retries. Any failure rolls all of it back.
 */
export class LearnerTx extends Context.Service<LearnerTx, {
  readonly write: <A, I, E, R>(
    request: WriteRequest<A, I>,
    decide: (context: WriteContext) => Effect.Effect<Decision<A>, E, R>
  ) => Effect.Effect<WriteResult<A>, E | WriteError, R>
}>()("tutor/learner-store/LearnerTx") {
  static readonly layer = Layer.effect(
    LearnerTx,
    Effect.gen(function*() {
      const { transaction } = yield* LearnerDb
      const scheduler = yield* ReviewScheduler
      const idempotency = yield* IdempotencyRepo
      const gate = yield* RateGate
      const settingsRepo = yield* LearnerSettingsRepo
      const journal = yield* EventJournal
      const projections = yield* ProjectionStore
      const outbox = yield* OutboxRepo

      const remind = Effect.fnUntraced(function*(learnerId: Principal["learnerId"], after: LearnerProjection, courseId: CourseId) {
        const skills = skillsOf(after, courseId)
        const due = earliestDue(skills)
        if (Option.isNone(due)) return yield* outbox.cancelReminders(courseId)
        const dueSkills = skills.filter((s) => s.card.due !== null && !DateTime.isGreaterThan(s.card.due, due.value)).length
        yield* outbox.scheduleReminder({ learnerId, courseId, dueAt: due.value, dueSkills })
      })

      const write = <A, I, E, R>(
        request: WriteRequest<A, I>,
        decide: (context: WriteContext) => Effect.Effect<Decision<A>, E, R>
      ): Effect.Effect<WriteResult<A>, E | WriteError, R> =>
        transaction(Effect.gen(function*() {
          const { key, principal, tool } = request
          const argsHash = yield* idempotency.argsHash(tool, request.args)
          const seen = yield* idempotency.lookup({ key, tool, argsHash })
          if (Option.isSome(seen)) {
            const output = yield* Schema.decodeUnknownEffect(request.output)(seen.value).pipe(Effect.orDie)
            return { output, replayed: true, appended: [] }
          }
          // An event id older than the idempotency window still can't be appended twice.
          if (yield* journal.hasEvent(key)) return yield* new IdempotencyConflict({ key })
          yield* idempotency.prune

          const limits = yield* LearnerLimits
          yield* gate.take(`token:${principal.tokenId}`, limits.writesPerToken)
          yield* gate.take("learner", limits.writesPerLearner)

          const settings = yield* settingsRepo.getSettings
          const rules = { schedule: scheduler.next, defaultTimeZone: settings.timeZone }
          const before = yield* journal.replay(rules)
          const now = yield* DateTime.now
          const decision = yield* decide({ projection: before, now, timeZone: settings.timeZone })

          const enrolled = decision.events.flatMap((e) => (e._tag === "Enrolled" ? [e] : []))
          const counters = yield* settingsRepo.counters
          const quota = checkQuota("events", counters.events, decision.events.length, limits.maxEvents) ??
            checkQuota("enrolments", counters.enrolments, enrolled.length, limits.maxEnrolments) ??
            checkQuota("skills", counters.skills, enrolled.reduce((n, e) => n + e.skills.length, 0), limits.maxSkills)
          if (quota !== null) return yield* quota

          const appended = yield* journal.append({
            eventId: key,
            actor: { client: principal.client, tokenId: principal.tokenId, agent: principal.agent },
            occurredAt: now,
            events: decision.events
          })
          const after = appended.length === 0 ? before : yield* journal.replay(rules)
          const courses = new Set(appended.map((r) => r.event.courseId))
          yield* projections.persist(after, courses)
          yield* outbox.enqueueFacts(settings.learnerId, appended)
          if (settings.nudgesEnabled) {
            for (const courseId of courses) yield* remind(settings.learnerId, after, courseId)
          }
          yield* settingsRepo.addCounts({
            events: appended.length,
            enrolments: enrolled.length,
            skills: enrolled.reduce((n, e) => n + e.skills.length, 0)
          })

          const output = decision.respond(after, appended)
          const result = yield* Schema.encodeEffect(request.output)(output).pipe(Effect.orDie)
          yield* idempotency.save({ key, tool, argsHash, result })
          return { output, replayed: false, appended }
        })).pipe(Effect.withSpan("LearnerTx.write", { attributes: { tool: request.tool } }))

      return LearnerTx.of({ write })
    })
  )
}
