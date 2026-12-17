/**
 * StatedGuess: the logic. No host is imported here, so this module runs
 * unchanged under the web, terminal and iOS views and in a Story.
 *
 * It holds: the props and Model Schemas, the message and event Schemas
 * (named after what the learner asked for, never the gesture), the variant
 * Schema, the Command it runs, `init`/`update`, and pure derived values the
 * views read. It holds no markup, no styling, no focus, no keys.
 */
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Guess, type Reading } from "#domain/Guess"
import { Guesses } from "#services/Guesses"

// ── Variants ──────────────────────────────────────────────────────────────
// One Schema per axis, like a shadcn `cva` call without the classes. Each
// host maps a value to its own styling; the logic never branches on it.
export const StatedGuessVariant = {
  /** `inline` sits in a caption's sentence; `block` stands under a node. */
  density: Schema.Literals(["inline", "block"])
}
export type Density = typeof StatedGuessVariant.density.Type

// ── Messages and events ───────────────────────────────────────────────────
// `RequestedChange` is a click on web, `c` in the terminal and a tap on iOS.
export const StatedGuessMessage = UiSchema.TaggedEnum({
  RequestedChange: {},
  CancelledChange: {},
  PickedReading: { readingId: Schema.String },
  RequestedWhy: {},
  DismissedWhy: {},
  RequestedUndo: {},
  SucceededCorrection: { readingId: Schema.String },
  FailedCorrection: { reason: Schema.String }
})
export type StatedGuessMessage = typeof StatedGuessMessage.Type

/** What the parent hears: the learner corrected the tutor's reading. */
export const StatedGuessEvents = UiSchema.TaggedEnum({
  Corrected: { guessId: Schema.String, readingId: Schema.String }
})

// ── The one I/O ───────────────────────────────────────────────────────────
// A Command.Service: host-free, so every surface provides the same Layer and
// only the HTTP client under `Guesses` differs.
export class SaveCorrection extends Command.Service<SaveCorrection>()("tutor/SaveCorrection", {
  args: { guessId: Schema.String, readingId: Schema.String },
  success: StatedGuessMessage
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const guesses = yield* Guesses
    return ({ guessId, readingId }) =>
      guesses.correct({ guessId, readingId }).pipe(
        Effect.match({
          onSuccess: () => StatedGuessMessage.SucceededCorrection({ readingId }),
          onFailure: (error) => StatedGuessMessage.FailedCorrection({ reason: error.reason })
        })
      )
  }))
}

// ── State ─────────────────────────────────────────────────────────────────
export const StatedGuessModel = Schema.Struct({
  /** stated: the sentence; choosing: the readings in place; why: the reason. */
  mode: Schema.Literals(["stated", "choosing", "why"]),
  /** The reading shown now. Optimistic: it changes before the save returns. */
  shown: Schema.String,
  /** The reading to go back to on Undo or on a failed save. */
  previous: Schema.NullOr(Schema.String),
  saving: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
export type StatedGuessModel = typeof StatedGuessModel.Type

export const StatedGuessProps = Schema.Struct({
  guess: Guess,
  density: StatedGuessVariant.density
})
export type StatedGuessProps = typeof StatedGuessProps.Type

// ── Derived values (pure; views and tests read these) ─────────────────────
export const readingOf = (props: StatedGuessProps, id: string): Reading | undefined =>
  props.guess.readings.find((r) => r.id === id)

/** "I read your example as half knowing." */
export const sentence = (props: StatedGuessProps, model: StatedGuessModel): string =>
  `${props.guess.lead} ${(readingOf(props, model.shown)?.label ?? model.shown).toLowerCase()}.`

/** The readings offered in place, the shown one marked. */
export const choices = (props: StatedGuessProps, model: StatedGuessModel) =>
  props.guess.readings.map((r) => ({ ...r, current: r.id === model.shown }))

export const canUndo = (model: StatedGuessModel) => model.previous !== null && !model.saving

// ── Definition and logic ──────────────────────────────────────────────────
const StatedGuessDef = Component.define({
  name: "StatedGuess",
  props: StatedGuessProps,
  model: StatedGuessModel,
  message: StatedGuessMessage,
  events: StatedGuessEvents
})

export const StatedGuessLogic = StatedGuessDef.logic({
  init: ($) => ({ mode: "stated" as const, shown: $.props.guess.picked, previous: null, saving: false, error: null }),
  update: {
    RequestedChange: ($) => $.evolve({ mode: "choosing", error: null }),
    CancelledChange: ($) => $.evolve({ mode: "stated" }),
    PickedReading: ($, { readingId }) =>
      readingId === $.model.shown || readOnly($.model)
        ? $.evolve({ mode: "stated" })
        : $.evolve({ mode: "stated", shown: readingId, previous: $.model.shown, saving: true, error: null })
          .run(SaveCorrection.make({ guessId: $.props.guess.id, readingId })),
    RequestedWhy: ($) => $.evolve({ mode: "why" }),
    DismissedWhy: ($) => $.evolve({ mode: "stated" }),
    RequestedUndo: ($) =>
      $.model.previous === null || $.model.saving
        ? $.model
        : $.evolve({ shown: $.model.previous, previous: null, saving: true, error: null })
          .run(SaveCorrection.make({ guessId: $.props.guess.id, readingId: $.model.previous })),
    SucceededCorrection: ($, { readingId }) =>
      $.evolve({ saving: false })
        .emit(StatedGuessEvents.Corrected({ guessId: $.props.guess.id, readingId })),
    FailedCorrection: ($, { reason }) =>
      $.evolve({ shown: $.model.previous ?? $.props.guess.picked, previous: null, saving: false, error: reason })
  }
})

/** One save at a time: a pick while saving is ignored. */
const readOnly = (model: StatedGuessModel) => model.saving
