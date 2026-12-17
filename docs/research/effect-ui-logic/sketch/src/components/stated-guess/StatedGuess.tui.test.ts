/**
 * The terminal view's own test: shortcuts reach the same logic. Runs on
 * TestHost without loading OpenTUI's native library, so plain Node works.
 */
import { TestOpenTuiEvents } from "@effect/ui-opentui/testing"
import { Effect, Layer } from "effect"
import { Component } from "effect/ui"
import { TestHost } from "effect/ui/testing"
import { Guesses } from "#services/Guesses"
import { SaveCorrection } from "./StatedGuess.logic.ts"
import { StatedGuessTui } from "./StatedGuess.tui.ts"

const Provided = StatedGuessTui.pipe(
  Component.provide(SaveCorrection.layer.pipe(Layer.provide(Guesses.layerMemory())))
)

const props = {
  guess: {
    id: "g1",
    lead: "I read your example as",
    readings: [{ id: "half", label: "Half knowing" }, { id: "not", label: "Not knowing" }],
    picked: "half",
    why: "You said the boy could follow each step."
  },
  density: "block" as const
}

export const shortcuts = Effect.gen(function*() {
  const root = yield* TestHost.mount(Provided, props)
  yield* TestHost.settle
  yield* TestOpenTuiEvents.pressKey("c")
  yield* TestHost.settle
  const afterC = root.model()?.mode
  yield* TestOpenTuiEvents.pressKey("escape")
  yield* TestHost.settle
  return { afterC, afterEscape: root.model()?.mode }
}).pipe(Effect.provide(Layer.merge(TestHost.layer(), TestOpenTuiEvents.layer)), Effect.scoped)

Effect.runPromise(shortcuts).then((r) => {
  if (r.afterC !== "choosing" || r.afterEscape !== "stated") throw new Error(JSON.stringify(r))
  console.log("ok  c opens the readings, Escape closes them (terminal)")
})
