/**
 * A guess the tutor states instead of asking: "I read your example as half
 * knowing." The learner corrects it right there. The page owns what the
 * reading is and saves it; this only knows whether the choices are out, and
 * what to go back to.
 */
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"

export const Reading = Schema.Struct({
  value: Schema.String,
  /** As it reads inside the sentence: "half knowing". */
  words: Schema.String
})
export type Reading = typeof Reading.Type

export const StatedGuessProps = Schema.Struct({
  /** The sentence up to the reading: "I read your example as". */
  lead: Schema.String,
  value: Schema.String,
  readings: Schema.Array(Reading),
  /** Why a change wasn't saved. The page puts the old reading back with it. */
  error: Schema.optional(Schema.String)
})
export type StatedGuessProps = typeof StatedGuessProps.Type

export const StatedGuessModel = Schema.Struct({
  choosing: Schema.Boolean,
  /** The reading before the learner's last change, which Undo goes back to. */
  before: Schema.NullOr(Schema.String),
  /** Undo was the last thing pressed, so screen readers hear the reading it went back to. */
  undone: Schema.optionalKey(Schema.Boolean)
})
export type StatedGuessModel = typeof StatedGuessModel.Type

export const StatedGuessMessage = UiSchema.TaggedEnum({
  PressedChange: {},
  PressedCancel: {},
  PickedReading: { value: Schema.String },
  PressedUndo: {}
})

export const StatedGuessEvents = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })

/** True once the reading is the learner's own, so it's drawn as theirs and Undo is there. */
export const isCorrected = ({ before }: StatedGuessModel, { value }: StatedGuessProps): boolean =>
  before !== null && before !== value

export const StatedGuessLogic = Component.define({
  name: "StatedGuess",
  props: StatedGuessProps,
  model: StatedGuessModel,
  message: StatedGuessMessage,
  events: StatedGuessEvents
}).logic({
  init: () => ({ choosing: false, before: null }),
  update: {
    PressedChange: ($) => $.evolve({ choosing: true }),
    PressedCancel: ($) => $.evolve({ choosing: false }),
    PickedReading: ($, { value }) =>
      value === $.props.value
        ? $.evolve({ choosing: false })
        : $.set({ choosing: false, before: $.props.value }).emit(StatedGuessEvents.Changed({ value })),
    // Only while the reading is still the learner's: once the page has put the old one back, there's nothing to undo.
    PressedUndo: ($) =>
      $.model.before === null || !isCorrected($.model, $.props)
        ? $.model
        : $.set({ choosing: false, before: null, undone: true }).emit(
            StatedGuessEvents.Changed({ value: $.model.before })
          )
  }
})

export interface StatedGuessOptions<M> extends StatedGuessProps {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly onChange: (value: string) => M
}

/** The reading as the sentence has it. */
export const readingWords = ({ readings, value }: StatedGuessProps): string =>
  readings.find((reading) => reading.value === value)?.words ?? value

export const guessSentence = (props: StatedGuessProps): string => `${props.lead} ${readingWords(props)}.`

/** What screen readers hear: the learner's reading after a change, and the one Undo went back to. */
export const guessAnnouncement = (model: StatedGuessModel, props: StatedGuessProps): string =>
  isCorrected(model, props) || model.undone === true ? guessSentence(props) : ""

/** The choice focus goes to as the choices open: the reading it has, or else the first. */
export const focusedReading = ({ readings, value }: StatedGuessProps): string | undefined =>
  (readings.find((reading) => reading.value === value) ?? readings[0])?.value
