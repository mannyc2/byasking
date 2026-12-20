import { Effect } from "effect"
import { Query } from "effect/ui"
import { AsyncResult } from "effect/reactivity"
import { Account, Agents } from "./Account.ts"

/** Asks again while no agent is connected, so a page that shows how to connect one notices when it has come. */
export class GetAgents extends Query.Service<GetAgents>()("tutor/web/GetAgents", {
  success: Agents,
  staleTime: "5 seconds",
  refetchInterval: (result) =>
    AsyncResult.isSuccess(result) && result.value.agents.length > 0 ? undefined : "10 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(Account, (account) => () => account.agents))
}
