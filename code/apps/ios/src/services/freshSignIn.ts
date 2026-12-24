/**
 * Signing in again without leaving. Making a token, saving a key and deleting
 * the account each take a sign-in from the last ten minutes, and one that may
 * manage the account. A code gives the phone a new token that is both, and it
 * takes the old one's place.
 */
import { invalidateAll } from "@tutor/client/readAgain"
import { ApiClient } from "@tutor/core/client"
import { Effect, Option } from "effect"
import { HttpClient } from "effect/http"
import { Command } from "effect/ui"
import { Auth } from "./auth.ts"
import { askForToken, clientAs, DevicePoll, PollArgs } from "./signIn.ts"
import { GetHistory, GetGrants, GetTokens } from "@tutor/client/reads"

/** Asks once more whether the code was approved, for a learner who's signed in already. */
export class RenewSignIn extends Command.Service<RenewSignIn>()("tutor/ios/RenewSignIn", {
  args: PollArgs,
  success: DevicePoll,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      const current = yield* ApiClient

      /** Puts `token` in the old one's place, if the same learner stands behind both. */
      const take = Effect.fnUntraced(function* (token: string) {
        const renewed = yield* clientAs(token)
        const swap = Effect.gen(function* () {
          const [before, after] = yield* Effect.all([current.read.whoami(), renewed.read.whoami()], { concurrency: 2 })
          if (before.learnerId !== after.learnerId) return false
          const old = yield* auth.bearer
          yield* auth.signIn(token)
          if (Option.isSome(old)) {
            yield* Effect.flatMap(clientAs(old.value), (held) => held.write.sign_out()).pipe(Effect.ignore)
          }
          return true
        })
        // A token the phone doesn't keep mustn't stay good for anyone.
        const drop = Effect.ignore(renewed.write.sign_out())
        const taken = yield* Effect.tapError(swap, () => drop)
        if (!taken) yield* drop
        return taken
      })

      return (code) =>
        Effect.gen(function* () {
          const answer = yield* askForToken(code)
          if (answer._tag !== "Token") return answer
          // Once the code is spent this is the only copy of the token, so leaving the screen doesn't stop it halfway.
          if (!(yield* Effect.uninterruptible(take(answer.token)))) return { _tag: "OtherAccount" } as const
          // What the old token couldn't read, and the list of tokens, which has a new one in it.
          yield* invalidateAll(GetTokens, GetGrants, GetHistory)
          return { _tag: "Approved" } as const
        }).pipe(
          Effect.orElseSucceed((): DevicePoll => ({ _tag: "Failed" })),
          Effect.provideService(HttpClient.HttpClient, http)
        )
    })
  )
}
