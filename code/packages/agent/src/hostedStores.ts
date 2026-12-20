import { Context } from "effect"
import type { Principal } from "@tutor/core"
import type { DiagramStore } from "@tutor/core/ports/DiagramStore"
import type { StageStore } from "@tutor/core/ports/StageStore"

/**
 * Where the hosted tutor draws: the caller's own stage and diagrams, the same ones their page shows and their own agent
 * writes to. The server has them per learner, so this gives out one learner's at a time and a turn can't reach another's.
 */
export class HostedStores extends Context.Service<
  HostedStores,
  {
    readonly of: (caller: Principal) => {
      readonly diagrams: DiagramStore["Service"]
      readonly stage: StageStore["Service"]
    }
  }
>()("@tutor/agent/hostedStores") {}
