import { Context, DateTime, Duration, Effect, Layer, Option } from "effect"
import { sql } from "drizzle-orm"
import type { LearnerId } from "@tutor/domain"
import type { JobView, LiveChange } from "@tutor/core"
import { makeBoardMethods } from "./boardHandlers.ts"
import { isBoardMethod } from "./boardRpc.ts"
import { LearnerCommands } from "./commands.ts"
import { dieOnDbError, LearnerDb } from "./db/client.ts"
import { OutboxDispatcher } from "./dispatch.ts"
import { LiveHub } from "./live.ts"
import { Reminders } from "./reminders.ts"
import { CredentialsRepo } from "./repos/credentials.ts"
import { EventJournal } from "./repos/events.ts"
import { JobRepo } from "./repos/jobs.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { type OutboxChannel, OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { RateGate } from "./repos/rateGate.ts"
import { SecretsRepo } from "./repos/secrets.ts"
import { SessionRepo } from "./repos/sessions.ts"
import { TranscriptRepo } from "./repos/transcripts.ts"
import {
  AccountMethods,
  isAccountMethod,
  isLearnerMethod,
  type LearnerMethodName,
  LearnerMethods,
  type NextAlarm,
  serve,
  type WireResult
} from "./rpc.ts"
import { makeAccountStoreMethods, makeStoreMethods } from "./storeAdapter.ts"
import { makeAppendTurns } from "./transcriptUploads.ts"
import { LearnerTx } from "./tx.ts"
import type { HandlersOf } from "./wire.ts"

/** The object's one alarm. `none` clears it. */
export class AlarmClock extends Context.Service<
  AlarmClock,
  {
    readonly set: (at: Option.Option<DateTime.Utc>) => Effect.Effect<void>
  }
>()("@tutor/learner-store/object/AlarmClock") {}

/**
 * Closes the learner's live sockets when their account is deleted, answering how many it closed. The Durable Object
 * gives one over its hibernating sockets; where there are none, it closes nothing.
 */
export const LiveSockets = Context.Reference<{
  readonly closeAll: (code: number, reason: string) => Effect.Effect<number>
}>("@tutor/learner-store/object/LiveSockets", { defaultValue: () => ({ closeAll: () => Effect.succeed(0) }) })

/** Every table of the learner's: not SQLite's own, the platform's (`_cf_`) or the migration journal. */
const LEARNER_TABLES = sql.raw(
  "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '\\_%' ESCAPE '\\'"
)

/** At most this many outbox rows go out per channel and alarm; as many as that re-arms the alarm at once for the rest. */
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
    /** Closes stale sessions, sends ready outbox rows, prunes what is spent, and re-arms. */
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
        const appendTurns = yield* makeAppendTurns
        const sessions = yield* SessionRepo
        const outbox = yield* OutboxRepo
        const dispatcher = yield* OutboxDispatcher
        const live = yield* LiveHub
        const clock = yield* AlarmClock
        const gate = yield* RateGate
        const reminders = yield* Reminders
        const tx = yield* LearnerTx
        const { db, transaction } = yield* LearnerDb

        const secrets = yield* SecretsRepo.lazy(learnerId)
        const sockets = yield* LiveSockets

        const nextAlarm = Effect.gen(function* () {
          const now = yield* DateTime.now
          const due = yield* projections.nextDueAt(now)
          const send = yield* outbox.nextAvailableAt
          return Option.map(earliest([...Option.toArray(due), ...Option.toArray(send)]), (at): NextAlarm => ({
            at,
            reason:
              Option.isSome(due) && DateTime.toEpochMillis(due.value) === DateTime.toEpochMillis(at)
                ? "review_due"
                : "outbox"
          }))
        })
        const arm = Effect.flatMap(nextAlarm, (next) => clock.set(Option.map(next, ({ at }) => at)))
        yield* dieOnDbError(settings.ensure(learnerId))
        // A deploy can change the fold. Everything below reads the tables it fills, so they are brought up to date first.
        if (yield* dieOnDbError(tx.refresh)) yield* dieOnDbError(arm)

        const changed = (changes: ReadonlyArray<LiveChange>) => Effect.andThen(live.publish(changes), dieOnDbError(arm))
        const afterJob = (job: JobView) => Effect.as(changed([jobChanged(job)]), job)

        const storeMethods = yield* makeStoreMethods(changed, afterJob)
        const board = yield* makeBoardMethods(changed, dieOnDbError(arm))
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
          // Which day a check counts for depends on the time zone, and with it when its skill is due.
          setTimeZone: serve(M.setTimeZone, ({ timeZone }) =>
            dieOnDbError(Effect.andThen(transaction(Effect.andThen(settings.setTimeZone(timeZone), tx.rebuild)), arm))
          ),
          setNudges: serve(M.setNudges, ({ enabled }) =>
            dieOnDbError(
              Effect.andThen(transaction(Effect.andThen(settings.setNudges(enabled), reminders.reschedule)), arm)
            )
          ),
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
          appendTurns: serve(M.appendTurns, ({ principal, turns }) => dieOnDbError(appendTurns(principal, turns))),
          listTurns: serve(M.listTurns, ({ after, externalSessionId, limit }) =>
            dieOnDbError(transcripts.listTurns({ externalSessionId, limit, ...(after === null ? {} : { after }) }))
          )
        }

        // Every row in one transaction, so a deletion that stops halfway leaves the learner as they were.
        const wipeAll = Effect.gen(function* () {
          const tables = yield* transaction(
            Effect.gen(function* () {
              const names = yield* db.all<{ name: string }>(LEARNER_TABLES)
              for (const { name } of names) yield* db.run(sql`DELETE FROM ${sql.identifier(name)}`)
              return names.length
            })
          )
          yield* clock.set(Option.none())
          return { tables, sockets: yield* sockets.closeAll(4410, "account deleted") }
        })

        const A = AccountMethods
        const account: HandlersOf<typeof AccountMethods> = {
          ...(yield* makeAccountStoreMethods(changed, dieOnDbError(arm))),
          putSecret: serve(A.putSecret, ({ name, value }) =>
            Effect.flatMap(secrets, (s) => dieOnDbError(s.put(name, value)))
          ),
          secretStatus: serve(A.secretStatus, ({ name }) =>
            Effect.flatMap(secrets, (s) => dieOnDbError(s.status(name)))
          ),
          // A secret that won't open is a defect here: nothing the caller sent can fix it, and storing it again can.
          getSecret: serve(A.getSecret, ({ name }) => Effect.flatMap(secrets, (s) => Effect.orDie(s.get(name)))),
          deleteSecret: serve(A.deleteSecret, ({ name }) =>
            Effect.flatMap(secrets, (s) => dieOnDbError(s.delete(name)))
          ),
          wipeAll: serve(A.wipeAll, () => dieOnDbError(wipeAll)),
          wake: serve(A.wake, () => Effect.andThen(alarm, dieOnDbError(nextAlarm)))
        }

        const call = (method: string, input: unknown): Effect.Effect<WireResult> =>
          (isLearnerMethod(method)
            ? methods[method](input)
            : isAccountMethod(method)
              ? account[method](input)
              : isBoardMethod(method)
                ? board[method](input)
                : Effect.die(`The Learner object has no method ${method}`)
          ).pipe(Effect.withSpan("LearnerObject.call", { attributes: { method } }))

        /** Sends a channel's ready rows. `refused`: its queue took none, or only some, of them. */
        const drain = (channel: OutboxChannel) =>
          outbox.drain(channel, dispatcher.send, DRAIN_BATCH).pipe(
            Effect.map((sent) => (sent === DRAIN_BATCH ? "more" : "done")),
            Effect.catchTag("OutboxDispatchFailed", (e) => Effect.as(Effect.logWarning(e.message), "refused"))
          )

        const alarm = Effect.gen(function* () {
          yield* sessions.closeStale
          // Each on its own: a queue that is down doesn't hold up the other.
          const drained = [yield* drain("notification"), yield* drain("analytics")]
          // A reminder that just went out makes room for the next one.
          yield* transaction(reminders.reschedule)
          yield* outbox.prune
          yield* gate.prune
          const now = yield* DateTime.now
          if (drained.includes("more")) return yield* clock.set(Option.some(now))
          if (drained.includes("refused")) return yield* clock.set(Option.some(DateTime.addDuration(now, DRAIN_RETRY)))
          yield* arm
        }).pipe(dieOnDbError, Effect.withSpan("LearnerObject.alarm"))

        return LearnerObject.of({ call, alarm })
      })
    )
}
