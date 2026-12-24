import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider"
import { Context, Duration, Effect } from "effect"
import { DELETION_GRACE_DAYS } from "@tutor/core/capabilities/account"
import { allGrantsOf } from "../auth/grants.ts"

/** How long a deletion can be undone, from the moment the learner asks for it. */
export const ACCOUNT_DELETION_GRACE = Duration.days(DELETION_GRACE_DAYS)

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
  yield* Effect.forEach(grants, ({ id }) => Effect.promise(() => oauth.revokeGrant(id, userId)), {
    concurrency: 1,
    discard: true
  })
  return grants.length
})
