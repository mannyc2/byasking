import { Effect } from "effect"
import { Query } from "effect/ui"
import { Account, Me } from "./Account.ts"

export class GetMe extends Query.Service<GetMe>()("tutor/web/GetMe", { success: Me, staleTime: "30 seconds" }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const account = yield* Account
      return () => account.me
    })
  )
}
