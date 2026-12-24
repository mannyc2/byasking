import { it } from "@effect/vitest"
import { Effect, Layer, type Scope } from "effect"

/** Any failure of a test's step; a flipped effect fails with what it would have answered. */
type Failure = object | string | number | boolean | void

/**
 * `it.effect` for a test written as a generator. Each one runs over a `layer` built anew for it, so no test sees what
 * another did, on a test clock and in a scope of its own.
 */
export const testOver =
  <Services, LayerError>(layer: Layer.Layer<Services, LayerError>) =>
  (name: string, body: () => Generator<Effect.Effect<unknown, Failure, Services | Scope.Scope>, void, never>) =>
    it.effect(name, () => Effect.gen(body).pipe(Effect.provide(layer)))

export const test = testOver(Layer.empty)
