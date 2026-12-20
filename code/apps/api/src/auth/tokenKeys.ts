import { Effect, Layer, Option } from "effect"
import { TokenEdgeVerifier, TokenKeyRing } from "@tutor/auth"
import { WorkerConfig } from "../config.ts"

/**
 * Checks personal tokens with the Worker's own keys: the current version, which signs new tokens, and the one before it
 * when there is one. Raising `TOKEN_EDGE_KEY_VERSION` rotates the key, and a second rise retires the oldest tokens.
 */
export const TokenVerifierLive = TokenEdgeVerifier.layer.pipe(
  Layer.provide(
    Layer.unwrap(
      Effect.map(WorkerConfig, ({ previousTokenEdgeKey, tokenEdgeKey, tokenEdgeKeyVersion: current }) =>
        TokenKeyRing.layer(current, [
          [current, tokenEdgeKey],
          ...Option.toArray(previousTokenEdgeKey).map((key) => [current - 1, key] as const)
        ])
      )
    )
  ),
  // A key that can't be imported is a bad deploy, and no request can do anything about it.
  Layer.orDie
)
