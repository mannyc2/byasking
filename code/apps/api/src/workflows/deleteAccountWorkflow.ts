import { Console, Context, DateTime, Effect, Option, Schema } from "effect"
import { AccountDirectory } from "@tutor/auth"
import { BillingRepo } from "@tutor/billing"
import type { Jurisdiction } from "@tutor/core"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { LearnerId } from "@tutor/domain"
import { AccountAccess, auditLine, type DeletionOutcome, TOMBSTONE_RETENTION } from "../background/deleteAccount.ts"
import { Learners } from "../services.ts"
import { type StepOptions, WorkflowSteps } from "./steps.ts"

/** What starts a deletion: the learner, by their pseudonymous id. Nothing else about them is in the instance. */
export const DeleteAccountParams = Schema.Struct({ learnerId: LearnerId })
export type DeleteAccountParams = typeof DeleteAccountParams.Type

/** The workflow's instance for a learner and the sweep that found them due: one per learner per hour at most. */
export const deletionInstanceId = (learnerId: LearnerId, scheduledTime: number) =>
  `delete-${learnerId}-${Math.floor(scheduledTime / 3_600_000)}`

/**
 * What is left of the user's web sign-in once the directory lets them go: their Better Auth user, accounts and
 * sessions, which hold their address. Answers how many rows went.
 */
export class SignInRecords extends Context.Service<
  SignInRecords,
  { readonly forget: (userId: string) => Effect.Effect<number> }
>()("@tutor/api/workflows/deleteAccountWorkflow/SignInRecords") {}

/** What the first step found. Only `due` goes on. */
type Verdict =
  | { readonly status: "due"; readonly userId: string; readonly jurisdiction: Jurisdiction }
  | { readonly status: Exclude<DeletionOutcome, "deleted"> }

/** What a run did, with the counts its audit line has. */
export interface DeletionReport {
  readonly outcome: DeletionOutcome
  readonly learnerId: LearnerId
  readonly grantsRevoked: number
  readonly sessionsEnded: number
  readonly tablesWiped: number
  readonly socketsClosed: number
  readonly signInRecords: number
}

/** Every step that reaches past the directory is retried a few times before the instance gives up on it. */
const RETRIED: StepOptions = { retries: { limit: 5, delay: "30 seconds", backoff: "exponential" } }

const nothing = { grantsRevoked: 0, sessionsEnded: 0, tablesWiped: 0, socketsClosed: 0, signInRecords: 0 }

/**
 * Deletes one learner's account in five durable steps, each kept once it succeeds and each safe to run again, so an
 * instance that stops anywhere resumes where it stopped and a second instance for the same learner finds nothing left:
 *
 * 1. The directory still has the learner, deleting, and the grace is over. An undo in time stops everything here.
 * 2. Every OAuth grant the user gave an agent is revoked, and every web session ends.
 * 3. The learner's object deletes every row it has (personal tokens and keys among them), closes their live sockets
 *    and clears its alarm.
 * 4. The catalogue takes them off every course they were shown on. Billing forgets their plan, their spend and their age
 *    answer. Then the directory forgets the learner and their alarm
 *    and keeps a tombstone, and the sign-in records that hold their address go. Billing is first: once the directory has
 *    let go, no later instance would come back for what was left.
 * 5. One audit line says what was done, with counts and the learner's pseudonymous id: never an address or a user id.
 */
export const deleteAccountWorkflow = Effect.fn("deleteAccountWorkflow")(function* ({ learnerId }: DeleteAccountParams) {
  const steps = yield* WorkflowSteps
  const directory = yield* AccountDirectory
  const access = yield* AccountAccess
  const accounts = yield* Learners
  const billing = yield* BillingRepo
  const catalogue = yield* CourseStore
  const signIn = yield* SignInRecords
  const log = yield* Console.Console

  const verdict = yield* steps.run(
    "verify grace elapsed",
    Effect.gen(function* () {
      const found = yield* directory.findByLearnerId(learnerId)
      if (Option.isNone(found)) return { status: "gone" } satisfies Verdict
      const { deleteAfter, jurisdiction, status, userId } = found.value
      if (status !== "deleting" || Option.isNone(deleteAfter)) return { status: "cancelled" } satisfies Verdict
      if (DateTime.isGreaterThan(deleteAfter.value, yield* DateTime.now)) return { status: "not_due" } satisfies Verdict
      return { status: "due", userId, jurisdiction } satisfies Verdict
    })
  )
  if (verdict.status !== "due") return { outcome: verdict.status, learnerId, ...nothing } satisfies DeletionReport
  const { jurisdiction, userId } = verdict

  const revoked = yield* steps.run(
    "revoke grants and sessions",
    Effect.all(
      { grantsRevoked: access.revokeGrants(userId), sessionsEnded: access.endSessions(userId) },
      { concurrency: 1 }
    ),
    RETRIED
  )
  const wiped = yield* steps.run(
    "wipe learner object",
    Effect.map(accounts.object({ learnerId, jurisdiction }).wipeAll({}), ({ sockets, tables }) => ({
      tablesWiped: tables,
      socketsClosed: sockets
    })),
    RETRIED
  )
  const forgotten = yield* steps.run(
    "forget directory entry",
    Effect.gen(function* () {
      yield* catalogue.forgetLearner(learnerId)
      yield* billing.forget(learnerId)
      yield* directory.clearAlarm(learnerId)
      yield* directory.recordTombstone({ learnerId, jurisdiction, purgeAfter: TOMBSTONE_RETENTION })
      return { signInRecords: yield* signIn.forget(userId) }
    }),
    RETRIED
  )
  const report: DeletionReport = { outcome: "deleted", learnerId, ...revoked, ...wiped, ...forgotten }
  yield* steps.run(
    "write audit event",
    Effect.sync(() => log.info(auditLine({ learnerId, jurisdiction, ...revoked, ...wiped })))
  )
  return report
})
