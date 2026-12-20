import { Effect } from "effect"
import { Query } from "effect/ui"
import { Account, Agents } from "./Account.ts"
import { ApiFailed } from "./apiClient.ts"

/**
 * Who can reach the learner's courses. It has no `refetchInterval`, since it can't know whether anyone is waiting for an
 * agent: `Today` asks again while its dialog is open, and an idle page wakes nothing.
 */
export class GetAgents extends Query.Service<GetAgents>()("tutor/web/GetAgents", {
  success: Agents,
  error: ApiFailed,
  staleTime: "5 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(Account, (account) => () => account.agents))
}
