import { Effect, Layer, Logger } from "effect"
import { DevTools } from "effect/devtools"

/**
 * For looking inside a local `alchemy dev` run: logs laid out for a terminal, and every span sent to the Effect devtools
 * on this machine (the editor extension, or its TUI, listening on port 34437). Turn it on with EFFECT_DEVTOOLS=true.
 *
 * It is provided per event, because a Worker may only use a socket from the event that opened it.
 */
export const inspectLocally = Effect.provide(Layer.mergeAll(Logger.layer([Logger.consolePretty()]), DevTools.layer()))
