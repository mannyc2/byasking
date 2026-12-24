import { RuntimeContext } from "alchemy/RuntimeContext"
import { Effect } from "effect"

/**
 * Runs a call on one of the Worker's bindings. Alchemy types those calls as needing the runtime's context, and
 * `phantom` is its empty layer for saying that the code already runs there.
 */
export const inWorker = Effect.provide(RuntimeContext.phantom)
