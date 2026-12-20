/**
 * A code morph the tutor talks through. The bar's clock moves the code to each step as its first word is said, and
 * stepping the code by hand sends the clock to the same place, so the words and the code never part.
 */
import {
  CodeMorphSpec,
  momentOfStep,
  morphScript,
  NarrationTrack,
  StageClockState,
  type StageTimeline,
  stageTimeline
} from "@tutor/media"
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"

export const NarratedMorphProps = Schema.Struct({
  spec: CodeMorphSpec,
  /** Read from the spec's own captions, as `morphScript` gives them. */
  track: Schema.optional(NarrationTrack),
  autoPlay: Schema.optional(Schema.Boolean),
  reducedMotion: Schema.optional(Schema.Boolean)
})
export type NarratedMorphProps = typeof NarratedMorphProps.Type

export const NarratedMorphModel = Schema.Struct({
  step: Schema.Int,
  goTo: Schema.optionalKey(Schema.Struct({ ms: Schema.Finite, turn: Schema.Int }))
})
export type NarratedMorphModel = typeof NarratedMorphModel.Type

export const NarratedMorphMessage = UiSchema.TaggedEnum({
  MovedClock: { clock: StageClockState },
  SteppedCode: { index: Schema.Int }
})

/** The lesson's own timeline: a voice's times when there's one, and reading pace when there isn't. */
export const morphTimeline = ({ spec, track }: NarratedMorphProps): StageTimeline =>
  stageTimeline(morphScript(spec), track && { words: track.wordTimings, durationMs: track.durationMs })

export const NarratedMorphLogic = Component.define({
  name: "NarratedMorph",
  props: NarratedMorphProps,
  model: NarratedMorphModel,
  message: NarratedMorphMessage
}).logic({
  init: () => ({ step: 0 }),
  update: {
    MovedClock: ($, { clock }) => $.evolve({ step: clock.currentMorphStep }),
    SteppedCode: ($, { index }) => {
      const ms = momentOfStep(morphTimeline($.props), "Morph", index) ?? 0
      return $.set({ step: index, goTo: { ms, turn: ($.model.goTo?.turn ?? 0) + 1 } })
    }
  }
})

export interface NarratedMorphOptions extends NarratedMorphProps {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
}

/** What each half of it is given. */
export const narratedParts = (props: NarratedMorphProps, model: NarratedMorphModel) => {
  const { autoPlay, reducedMotion, spec, track } = props
  return {
    code: { key: "code", spec, at: model.step, hideCaption: true, reducedMotion },
    bar: { key: "bar", timeline: morphTimeline(props), track, autoPlay, reducedMotion, goTo: model.goTo }
  }
}
