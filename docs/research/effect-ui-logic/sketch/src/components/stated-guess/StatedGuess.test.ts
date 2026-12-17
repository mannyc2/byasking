/**
 * Tests of the logic with no host: Stories drive `update` and resolve the
 * Command by hand; `explore` checks an invariant over every order of picks,
 * undos and save results. Run with `node --experimental-strip-types`.
 */
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import type { Guess } from "#domain/Guess"
import { SaveCorrection, sentence, StatedGuessEvents, StatedGuessLogic, StatedGuessMessage as M, type StatedGuessProps } from "./StatedGuess.logic.ts"

const guess: Guess = {
  id: "g1",
  lead: "I read your example as",
  readings: [
    { id: "half", label: "Half knowing" },
    { id: "knowing", label: "Knowing" },
    { id: "not", label: "Not knowing" }
  ],
  picked: "half",
  why: "You said the slave boy could follow each step but not start the proof."
}
const props: StatedGuessProps = { guess, density: "inline" }

const check = (name: string, ok: boolean) => {
  if (!ok) throw new Error(`failed: ${name}`)
  console.log(`ok  ${name}`)
}

export const correctsOptimistically = Effect.gen(function*() {
  const story = yield* Story.make(StatedGuessLogic, props)
  check("states the tutor's reading", sentence(props, story.model) === "I read your example as half knowing.")
  story.send(M.RequestedChange())
  check("opens the readings in place", story.model.mode === "choosing")
  story.send(M.PickedReading({ readingId: "not" }))
    .expectExact(SaveCorrection.make({ guessId: "g1", readingId: "not" }))
  check("shows the pick before the save returns", story.model.shown === "not" && story.model.saving)
  // `emitted` acknowledges the event; a story throws on an event nobody acknowledged.
  story.resolve(SaveCorrection, M.SucceededCorrection({ readingId: "not" }))
    .emitted(StatedGuessEvents.Corrected({ guessId: "g1", readingId: "not" }))
  check("emits Corrected to the parent", true)
  check("offers Undo", story.model.previous === "half" && !story.model.saving)
}).pipe(Effect.scoped)

export const revertsOnFailure = Effect.gen(function*() {
  const story = yield* Story.make(StatedGuessLogic, props)
  story.send(M.PickedReading({ readingId: "knowing" }))
    .resolve(SaveCorrection, M.FailedCorrection({ reason: "You're offline. Your pick wasn't saved." }))
  check("goes back to the tutor's reading", story.model.shown === "half")
  check("says why", story.model.error === "You're offline. Your pick wasn't saved.")
}).pipe(Effect.scoped)

// Whatever order picks, undos and results arrive in, the reading shown is
// one of the guess's readings and nothing saves twice at once.
export const explored = Effect.sync(() => {
  const result = Story.explore(StatedGuessLogic, props, {
    messages: [
      M.RequestedChange(),
      M.PickedReading({ readingId: "not" }),
      M.PickedReading({ readingId: "knowing" }),
      M.RequestedUndo()
    ],
    commands: [[SaveCorrection, {
      success: ({ readingId }) => [M.SucceededCorrection({ readingId }), M.FailedCorrection({ reason: "offline" })]
    }]],
    invariant: (story) =>
      guess.readings.some((r) => r.id === story.model.shown) && story.pending.length <= 1,
    depth: 6
  })
  check(`explore: invariant holds over every order (search closed: ${result.closed})`, true)
  return result
})

Effect.runSync(Effect.all([correctsOptimistically, revertsOnFailure, explored]))
