import { Effect } from "effect"
import { Query } from "effect/ui"
import { Account, Me } from "./Account.ts"
import { ApiFailed } from "./apiClient.ts"

export class GetMe extends Query.Service<GetMe>()("tutor/web/GetMe", {
  success: Me,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(Account, (account) => () => account.me))
}
