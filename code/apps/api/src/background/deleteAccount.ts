import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider"
import { Console, Context, DateTime, Duration, Effect, Option } from "effect"
import { AccountDirectory } from "@tutor/auth"
import { BillingRepo } from "@tutor/billing"
import type { LearnerId } from "@tutor/domain"
import type { AccountClient } from "@tutor/learner-store/ports"
import { allGrantsOf } from "../auth/grants.ts"
import type { LearnerAddress } from "../services.ts"

/** How long a deletion can be undone, from the moment the learner asks for it. */
export const ACCOUNT_DELETION_GRACE = Duration.days(7)

/** How long a deleted learner's tombstone is kept: their id is never handed out again while backups may hold it. */
export const TOMBSTONE_RETENTION = Duration.days(90)

/** Each learner's object, for what their account asks of it: settings, secrets, corrections, wiping and waking. */
export class LearnerAccounts extends Context.Service<
  LearnerAccounts,
  {
    readonly object: (learner: LearnerAddress) => AccountClient<never>
  }
>()("@tutor/api/background/deleteAccount/LearnerAccounts") {}

/** Everything that lets someone in as the user: the agents' OAuth grants and the browser's sign-in sessions. */
export class AccountAccess extends Context.Service<
  AccountAccess,
  {
    /** Revokes every grant the user gave an agent, and answers how many there were. */
    readonly revokeGrants: (userId: string) => Effect.Effect<number>
    /** Ends every web session the user has, and answers how many there were. */
    readonly endSessions: (userId: string) => Effect.Effect<number>
  }
>()("@tutor/api/background/deleteAccount/AccountAccess") {}

/** Revokes every grant of the user's, read to the last page first so revoking doesn't move the pages under it. */
export const revokeAllGrants = Effect.fn("revokeAllGrants")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants" | "revokeGrant">,
  userId: string
) {
  const grants = yield* allGrantsOf(oauth, userId)
  yield* Effect.forEach(grants, ({ id }) => Effect.promise(() => oauth.revokeGrant(id, userId)), { discard: true })
  return grants.length
})

/** The deletion's audit record as one JSON line in Workers Logs: ids and counts, never an address or a user id. */
export const auditLine = (fields: {
  readonly learnerId: LearnerId
  readonly jurisdiction: string
  readonly grantsRevoked: number
  readonly sessionsEnded: number
  readonly tablesWiped: number
  readonly socketsClosed: number
}) => JSON.stringify({ level: "info", event: "account_deleted", ...fields })

/** What a run of the deletion did. Only `deleted` changed anything. */
export type DeletionOutcome = "deleted" | "not_due" | "cancelled" | "gone"

/**
 * Deletes one learner's account once its grace has run out, in five steps that are each safe to run again: a run that
 * stops halfway leaves the account `deleting` and due, and the next sweep finishes it.
 *
 * 1. The directory still has the learner, deleting, and the grace is over; an undo in time stops everything here.
 * 2. No agent and no browser can reach the account any longer.
 * 3. The learner's object deletes every row it has, closes their live sockets and clears its alarm.
 * 4. Billing forgets their plan, spend and age answer; then the directory forgets the learner and keeps a tombstone in
 *    its place, in one batch. The directory is last, since a learner it no longer has is never due again.
 * 5. One audit line says what was done, with counts and the learner's pseudonymous id: never their address or user.
 */
export const runAccountDeletion = Effect.fn("runAccountDeletion")(function* (learnerId: LearnerId) {
  const directory = yield* AccountDirectory
  const found = yield* directory.findByLearnerId(learnerId)
  if (Option.isNone(found)) return "gone" satisfies DeletionOutcome
  const { deleteAfter, jurisdiction, status, userId } = found.value
  if (status !== "deleting" || Option.isNone(deleteAfter)) return "cancelled" satisfies DeletionOutcome
  if (DateTime.isGreaterThan(deleteAfter.value, yield* DateTime.now)) return "not_due" satisfies DeletionOutcome

  const access = yield* AccountAccess
  const grants = yield* access.revokeGrants(userId)
  const sessions = yield* access.endSessions(userId)

  const wiped = yield* (yield* LearnerAccounts).object({ learnerId, jurisdiction }).wipeAll({})

  yield* (yield* BillingRepo).forget(learnerId)
  yield* directory.clearAlarm(learnerId)
  yield* directory.recordTombstone({ learnerId, jurisdiction, purgeAfter: TOMBSTONE_RETENTION })

  const log = yield* Console.Console
  log.info(
    auditLine({
      learnerId,
      jurisdiction,
      grantsRevoked: grants,
      sessionsEnded: sessions,
      tablesWiped: wiped.tables,
      socketsClosed: wiped.sockets
    })
  )
  return "deleted" satisfies DeletionOutcome
})
