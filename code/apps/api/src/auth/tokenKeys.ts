import { Effect, Layer } from "effect"
import { TokenEdgeVerifier, TokenKeyRing } from "@tutor/auth"
import { WorkerConfig } from "../config.ts"

/** Checks personal tokens with the Worker's own key, the only version there is so far. */
export const TokenVerifierLive = TokenEdgeVerifier.layer.pipe(
  Layer.provide(
    Layer.unwrap(Effect.map(WorkerConfig, ({ tokenEdgeKey }) => TokenKeyRing.layer(1, [[1, tokenEdgeKey]])))
  ),
  // A key that can't be imported is a bad deploy, and no request can do anything about it.
  Layer.orDie
)
