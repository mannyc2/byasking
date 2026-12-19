import { Context, Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"

export const Reading = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  description: Schema.String
})
export type Reading = typeof Reading.Type

export const GuessData = Schema.Struct({
  id: Schema.String,
  lead: Schema.String,
  picked: Schema.String,
  readings: Schema.Array(Reading),
  why: Schema.String
})
export type GuessData = typeof GuessData.Type

export class GuessCorrectionError extends Schema.TaggedError<
  GuessCorrectionError,
  { readonly brand: unique symbol }
>()("GuessCorrectionError", { reason: Schema.String }) {}

export class Guesses extends Context.Service<
  Guesses,
  {
    readonly correct: (args: {
      readonly guessId: string
      readonly readingId: string
    }) => Effect.Effect<void, GuessCorrectionError>
  }
>()("@tutor/gallery/components/StatedGuess.logic/Guesses") {
  static readonly layerInstant = Layer.succeed(this, {
    correct: () => Effect.void
  })
}

export const StatedGuessVariant = {
  density: Schema.Literals(["inline", "block"])
}
export type StatedGuessDensity = typeof StatedGuessVariant.density.Type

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

export const StatedGuessEvents = UiSchema.TaggedEnum({
  Corrected: { guessId: Schema.String, readingId: Schema.String }
})

export class SaveCorrection extends Command.Service<SaveCorrection>()(
  "@tutor/gallery/components/StatedGuess.logic/SaveCorrection",
  {
    args: { guessId: Schema.String, readingId: Schema.String },
    success: StatedGuessMessage
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const guesses = yield* Guesses
      return ({ guessId, readingId }) =>
        guesses.correct({ guessId, readingId }).pipe(
          Effect.match({
            onSuccess: () => StatedGuessMessage.SucceededCorrection({ readingId }),
            onFailure: (error) => StatedGuessMessage.FailedCorrection({ reason: error.reason })
          })
        )
    })
  )
}

export const StatedGuessModel = Schema.Struct({
  mode: Schema.Literals(["stated", "choosing", "why"]),
  shown: Schema.String,
  previous: Schema.NullOr(Schema.String),
  saving: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
export type StatedGuessModel = typeof StatedGuessModel.Type

export const StatedGuessProps = Schema.Struct({
  guess: GuessData,
  density: StatedGuessVariant.density
})
export type StatedGuessProps = typeof StatedGuessProps.Type

export const readingOf = (props: StatedGuessProps, id: string): Reading | undefined =>
  props.guess.readings.find((r) => r.id === id)

export const sentence = (props: StatedGuessProps, model: StatedGuessModel): string =>
  `${props.guess.lead} ${(readingOf(props, model.shown)?.label ?? model.shown).toLowerCase()}.`

export const choices = (props: StatedGuessProps, model: StatedGuessModel) =>
  props.guess.readings.map((r) => ({ ...r, current: r.id === model.shown }))

export const canUndo = (model: StatedGuessModel): boolean => model.previous !== null && !model.saving

const StatedGuessDef = Component.define({
  name: "StatedGuess",
  props: StatedGuessProps,
  model: StatedGuessModel,
  message: StatedGuessMessage,
  events: StatedGuessEvents
})

export const StatedGuessLogic = StatedGuessDef.logic({
  init: ($) => ({
    mode: "stated" as const,
    shown: $.props.guess.picked,
    previous: null,
    saving: false,
    error: null
  }),
  update: {
    RequestedChange: ($) => $.evolve({ mode: "choosing", error: null }),
    CancelledChange: ($) => $.evolve({ mode: "stated" }),
    PickedReading: ($, { readingId }) =>
      readingId === $.model.shown || $.model.saving
        ? $.evolve({ mode: "stated" })
        : $.evolve({
            mode: "stated",
            shown: readingId,
            previous: $.model.shown,
            saving: true,
            error: null
          }).run(SaveCorrection.make({ guessId: $.props.guess.id, readingId })),
    RequestedWhy: ($) => $.evolve({ mode: "why" }),
    DismissedWhy: ($) => $.evolve({ mode: "stated" }),
    RequestedUndo: ($) =>
      $.model.previous === null || $.model.saving
        ? $.model
        : $.evolve({
            shown: $.model.previous,
            previous: null,
            saving: true,
            error: null
          }).run(SaveCorrection.make({ guessId: $.props.guess.id, readingId: $.model.previous })),
    SucceededCorrection: ($, { readingId }) =>
      $.evolve({ saving: false }).emit(
        StatedGuessEvents.Corrected({ guessId: $.props.guess.id, readingId })
      ),
    FailedCorrection: ($, { reason }) =>
      $.evolve({
        shown: $.model.previous ?? $.props.guess.picked,
        previous: null,
        saving: false,
        error: reason
      })
  }
})

export const sampleGuess: GuessData = {
  id: "guess-meno-half",
  lead: "I read your example as",
  picked: "half",
  why: "You wrote that you know a word and do not know it, which fits neither of Meno's two cases.",
  readings: [
    { id: "half", label: "Half knowing", description: "Half knowing: the word on the tip of your tongue." },
    { id: "knowing", label: "Knowing", description: "Knowing: you know the word, you just cannot say it yet." },
    { id: "not", label: "Not knowing", description: "Not knowing: the word is gone until you find it." }
  ]
}
