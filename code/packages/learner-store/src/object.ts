import { Context, DateTime, Duration, Effect, Layer, Option } from "effect"
import type { LearnerId } from "@tutor/domain"
import type { JobView, LiveChange } from "@tutor/core"
import { LearnerCommands } from "./commands.ts"
import { dieOnDbError } from "./db/client.ts"
import { OutboxDispatcher } from "./dispatch.ts"
import { checkQuota, LearnerLimits } from "./limits.ts"
import { LiveHub } from "./live.ts"
import { CredentialsRepo } from "./repos/credentials.ts"
import { EventJournal } from "./repos/events.ts"
import { JobRepo } from "./repos/jobs.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { SessionRepo } from "./repos/sessions.ts"
import { TranscriptRepo } from "./repos/transcripts.ts"
import { isLearnerMethod, type LearnerMethodName, LearnerMethods, serve, type WireResult } from "./rpc.ts"
import { makeStoreMethods } from "./storeAdapter.ts"

/** The object's one alarm. `none` clears it. */
export class AlarmClock extends Context.Service<
  AlarmClock,
  {
    readonly set: (at: Option.Option<DateTime.Utc>) => Effect.Effect<void>
  }
>()("@tutor/learner-store/object/AlarmClock") {}

/** At most this many outbox rows go out per alarm; a full batch re-arms the alarm at once for the rest. */
export const DRAIN_BATCH = 100
/** After a queue refuses a batch, the alarm tries again this much later. */
export const DRAIN_RETRY = Duration.minutes(1)

const earliest = (times: ReadonlyArray<DateTime.Utc>): Option.Option<DateTime.Utc> =>
  times.reduce<Option.Option<DateTime.Utc>>(
    (min, t) => (Option.isSome(min) && !DateTime.isLessThan(t, min.value) ? min : Option.some(t)),
    Option.none()
  )

const jobChanged = (job: JobView): LiveChange => ({ _tag: "JobChanged", jobId: job.jobId, status: job.status })

/**
 * Everything the Learner Durable Object does, without the Cloudflare runtime: the typed methods behind its one `call`
 * entry point, and its alarm. After a write commits it publishes what moved to the live sockets and arms the alarm
 * for the earliest of the next review falling due and the next outbox row to send.
 */
export class LearnerObject extends Context.Service<
  LearnerObject,
  {
    readonly call: (method: string, input: unknown) => Effect.Effect<WireResult>
    /** Closes stale sessions, sends ready outbox rows, prunes sent ones, and re-arms. */
    readonly alarm: Effect.Effect<void>
  }
>()("@tutor/learner-store/object/LearnerObject") {
  static readonly layer = (learnerId: LearnerId) =>
    Layer.effect(
      LearnerObject,
      Effect.gen(function* () {
        const settings = yield* LearnerSettingsRepo
        const commands = yield* LearnerCommands
        const projections = yield* ProjectionStore
        const journal = yield* EventJournal
        const credentials = yield* CredentialsRepo
        const jobs = yield* JobRepo
        const transcripts = yield* TranscriptRepo
        const sessions = yield* SessionRepo
        const outbox = yield* OutboxRepo
        const dispatcher = yield* OutboxDispatcher
        const live = yield* LiveHub
        const clock = yield* AlarmClock
        yield* dieOnDbError(settings.ensure(learnerId))

        const arm = Effect.gen(function* () {
          const now = yield* DateTime.now
          const due = Option.filter(yield* projections.nextDueAt, (d) => DateTime.isGreaterThan(d, now))
          const send = yield* outbox.nextAvailableAt
          yield* clock.set(earliest([...Option.toArray(due), ...Option.toArray(send)]))
        })
        const changed = (changes: ReadonlyArray<LiveChange>) => Effect.andThen(live.publish(changes), dieOnDbError(arm))
        const afterJob = (job: JobView) => Effect.as(changed([jobChanged(job)]), job)

        const storeMethods = yield* makeStoreMethods(changed, afterJob)
        const M = LearnerMethods
        const methods: { readonly [K in LearnerMethodName]: (wire: unknown) => Effect.Effect<WireResult> } = {
          ...storeMethods,
          execute: serve(M.execute, ({ command, key, principal }) =>
            dieOnDbError(commands.execute(principal, key, command)).pipe(
              Effect.tap((outcome) =>
                changed(
                  [...new Set(outcome.events.map((e) => e.courseId))].map((courseId) => ({
                    _tag: "ProjectionChanged",
                    courseId,
                    seq: outcome.seq
                  }))
                )
              )
            )
          ),
          view: serve(M.view, () => dieOnDbError(projections.view)),
          history: serve(M.history, ({ courseId, skillId }) => dieOnDbError(journal.readBySkill(courseId, skillId))),
          settings: serve(M.settings, () =>
            dieOnDbError(
              Effect.map(settings.getSettings, (s) => ({ timeZone: s.timeZone, nudgesEnabled: s.nudgesEnabled }))
            )
          ),
          setTimeZone: serve(M.setTimeZone, ({ timeZone }) => dieOnDbError(settings.setTimeZone(timeZone))),
          setNudges: serve(M.setNudges, ({ enabled }) => dieOnDbError(settings.setNudges(enabled))),
          mintCredential: serve(M.mintCredential, ({ expiresInDays, ...input }) =>
            dieOnDbError(
              credentials.mint({
                ...input,
                expiresIn: expiresInDays === null ? Option.none() : Option.some(Duration.days(expiresInDays))
              })
            )
          ),
          authenticate: serve(M.authenticate, ({ token }) => dieOnDbError(credentials.authenticate(token))),
          listCredentials: serve(M.listCredentials, () => dieOnDbError(credentials.list)),
          revokeCredential: serve(M.revokeCredential, ({ tokenId }) => dieOnDbError(credentials.revoke(tokenId))),
          startJob: serve(M.startJob, ({ kind, statusMessage, ttlMs }) =>
            dieOnDbError(
              jobs.start({
                kind,
                ...(ttlMs === null ? {} : { ttl: Duration.millis(ttlMs) }),
                ...(statusMessage === null ? {} : { statusMessage })
              })
            ).pipe(Effect.flatMap(afterJob))
          ),
          getJob: serve(M.getJob, ({ jobId }) => dieOnDbError(jobs.get(jobId))),
          listJobs: serve(M.listJobs, ({ limit }) => dieOnDbError(jobs.list(limit))),
          updateJob: serve(M.updateJob, ({ jobId, ...patch }) =>
            dieOnDbError(jobs.update(jobId, patch)).pipe(Effect.flatMap(afterJob))
          ),
          cancelJob: serve(M.cancelJob, ({ jobId }) => dieOnDbError(jobs.cancel(jobId)).pipe(Effect.flatMap(afterJob))),
          appendTurns: serve(M.appendTurns, ({ turns }) =>
            Effect.gen(function* () {
              const limits = yield* LearnerLimits
              const quota = checkQuota("turnsPerAppend", 0, turns.length, limits.maxTurnsPerAppend)
              if (quota !== null) return yield* quota
              return yield* dieOnDbError(transcripts.appendTurns(turns))
            })
          ),
          listTurns: serve(M.listTurns, ({ after, externalSessionId, limit }) =>
            dieOnDbError(transcripts.listTurns({ externalSessionId, limit, ...(after === null ? {} : { after }) }))
          )
        }

        const call = (method: string, input: unknown): Effect.Effect<WireResult> =>
          isLearnerMethod(method)
            ? methods[method](input).pipe(Effect.withSpan("LearnerObject.call", { attributes: { method } }))
            : Effect.die(`The Learner object has no method ${method}`)

        const alarm = Effect.gen(function* () {
          yield* sessions.closeStale
          const { nudgesEnabled } = yield* settings.getSettings
          // With nudges off, ready reminders are marked sent without going out: they are dropped, not deferred.
          const sent = yield* outbox
            .drain(
              (messages) =>
                dispatcher.send(nudgesEnabled ? messages : messages.filter((m) => m.channel === "analytics")),
              DRAIN_BATCH
            )
            .pipe(
              Effect.asSome,
              Effect.catchTag("OutboxDispatchFailed", (e) =>
                Effect.as(Effect.logWarning(e.message), Option.none<number>())
              )
            )
          yield* outbox.prune
          const now = yield* DateTime.now
          if (Option.isNone(sent)) return yield* clock.set(Option.some(DateTime.addDuration(now, DRAIN_RETRY)))
          if (sent.value === DRAIN_BATCH) return yield* clock.set(Option.some(now))
          yield* arm
        }).pipe(dieOnDbError, Effect.withSpan("LearnerObject.alarm"))

        return LearnerObject.of({ call, alarm })
      })
    )
}
