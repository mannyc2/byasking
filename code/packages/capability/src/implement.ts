import { Effect } from "effect"
import type { AnyContract } from "./contract.ts"
import { watched } from "./watch.ts"

/** A handler as its contract's service: the same function, with every call watched. */
export const implement =
  <In, A, E, R>(contract: AnyContract, handler: (input: In) => Effect.Effect<A, E, R>) =>
  (input: In): Effect.Effect<A, E, R> =>
    watched(
      contract,
      Effect.suspend(() => handler(input))
    )
