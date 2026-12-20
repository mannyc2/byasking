/**
 * Code that changes a step at a time, so the learner sees what moved, what's new and what stayed. They can step
 * through it, pick a line to ask about, and fill in a blank. A clock can step it too, as the tutor talks.
 */
import {
  clampStep,
  CodeMorphSpec,
  evaluateSlotAnswer,
  isEditable,
  MorphTransition,
  planMorphTransition,
  SlotResult,
  SlotVerdict,
  slotsOf
} from "@tutor/media"
import { Schema, Stream } from "effect"
import { Component, Subscription, UiSchema } from "effect/ui"
import { resultWords, stepWords } from "./rows.logic.ts"

/** One spec for as long as it's on the stage. Give another its own key. */
export const CodeMorphProps = Schema.Struct({
  spec: CodeMorphSpec,
  /** The step a clock is at. The stage goes there when it changes, and the learner can still step away. */
  at: Schema.optional(Schema.Int),
  /** Leaves out what the tutor says about the step, for a page that says it somewhere else. */
  hideCaption: Schema.optional(Schema.Boolean),
  reducedMotion: Schema.optional(Schema.Boolean)
})
export type CodeMorphProps = typeof CodeMorphProps.Type

export const CodeMorphModel = Schema.Struct({
  stepIndex: Schema.Int,
  /** Null until there has been another. */
  previousStepIndex: Schema.NullOr(Schema.Int),
  /** How it got from the one to the other. */
  transition: MorphTransition,
  /** Goes up with each step, so the same change made twice plays twice. */
  turn: Schema.Int,
  selectedLineId: Schema.NullOr(Schema.String),
  /** What's in each blank, by its id. A blank two steps share keeps its answer. */
  slotValues: Schema.Record(Schema.String, Schema.String),
  slotResults: Schema.Record(Schema.String, SlotResult),
  showDiffGutter: Schema.Boolean,
  reducedMotion: Schema.Boolean,
  /** What screen readers hear about the last thing the learner did. */
  said: Schema.String
})
export type CodeMorphModel = typeof CodeMorphModel.Type

export const CodeMorphMessage = UiSchema.TaggedEnum({
  SteppedTo: { index: Schema.Int },
  NextStep: {},
  PrevStep: {},
  /** A clock got to another step. */
  FollowedClock: { index: Schema.Int },
  PickedLine: { lineId: Schema.String },
  /** Up or down from the line that's picked. */
  MovedPick: { by: Schema.Literals([-1, 1]) },
  EditedSlot: { slotId: Schema.String, value: Schema.String },
  SubmittedSlot: { slotId: Schema.String },
  ToggledDiff: {},
  ChangedMotion: { reduced: Schema.Boolean }
})
export type CodeMorphMessage = typeof CodeMorphMessage.Type

export const CodeMorphEvents = UiSchema.TaggedEnum({
  /** The learner stepped. A clock that drives it isn't told of its own steps. */
  Stepped: { index: Schema.Int },
  Picked: { lineId: Schema.NullOr(Schema.String) },
  Answered: { slotId: Schema.String, value: Schema.String, verdict: SlotVerdict }
})

const planBetween = (spec: CodeMorphSpec, from: number | null, to: number, reducedMotion: boolean): MorphTransition => {
  const step = spec.steps[to]
  // A spec has a step, and `to` was clamped to one, so this is only for the types.
  if (step === undefined) throw new RangeError(`There is no step ${to}.`)
  const before = from === null ? undefined : spec.steps[from]
  return planMorphTransition(before, step, { language: spec.language, reducedMotion })
}

/** A step as it opens: nothing came before it, so nothing moves. */
export const openAt = (spec: CodeMorphSpec, index: number, reducedMotion = false): CodeMorphModel => {
  const stepIndex = clampStep(spec, index)
  return {
    stepIndex,
    previousStepIndex: null,
    transition: planBetween(spec, null, stepIndex, reducedMotion),
    turn: 0,
    selectedLineId: null,
    slotValues: {},
    slotResults: {},
    showDiffGutter: true,
    reducedMotion,
    said: ""
  }
}

/** The model at another step. What the learner wrote and picked stays, as long as it's still there. */
export const steppedTo = (model: CodeMorphModel, spec: CodeMorphSpec, index: number): CodeMorphModel => {
  const stepIndex = clampStep(spec, index)
  if (stepIndex === model.stepIndex) return model
  const transition = planBetween(spec, model.stepIndex, stepIndex, model.reducedMotion)
  const isThere = transition.lines.some(({ id }) => id === model.selectedLineId)
  return {
    ...model,
    stepIndex,
    previousStepIndex: model.stepIndex,
    transition,
    turn: model.turn + 1,
    selectedLineId: isThere ? model.selectedLineId : null,
    said: stepWords(spec, stepIndex, transition)
  }
}

/** Whether the step on the stage has this blank, and it's the learner's to fill. */
const hasSlot = ({ stepIndex }: CodeMorphModel, { steps }: CodeMorphSpec, slotId: string): boolean =>
  (steps[stepIndex]?.lines ?? []).some((line) => isEditable(line) && slotsOf(line).some(({ id }) => id === slotId))

const without = <A>(record: Readonly<Record<string, A>>, key: string): Readonly<Record<string, A>> =>
  Object.fromEntries(Object.entries(record).filter(([each]) => each !== key))

export const CodeMorphLogic = Component.define({
  name: "CodeMorph",
  props: CodeMorphProps,
  model: CodeMorphModel,
  message: CodeMorphMessage,
  events: CodeMorphEvents
}).logic({
  init: ({ props }) => openAt(props.spec, props.at ?? 0, props.reducedMotion),
  update: ($, message) => {
    const {
      model,
      props: { spec }
    } = $
    const step = (index: number) => {
      const next = steppedTo(model, spec, index)
      return next === model ? model : $.set(next).emit(CodeMorphEvents.Stepped({ index: next.stepIndex }))
    }
    const pick = (lineId: string | null) =>
      $.evolve({ selectedLineId: lineId, said: "" }).emit(CodeMorphEvents.Picked({ lineId }))
    return CodeMorphMessage.match(message, {
      SteppedTo: ({ index }) => step(index),
      NextStep: () => step(model.stepIndex + 1),
      PrevStep: () => step(model.stepIndex - 1),
      // The tutor is already saying it, so it isn't said again.
      FollowedClock: ({ index }) => ({ ...steppedTo(model, spec, index), said: "" }),
      PickedLine: ({ lineId }) => {
        if (!model.transition.lines.some(({ id }) => id === lineId)) return model
        return pick(lineId === model.selectedLineId ? null : lineId)
      },
      MovedPick: ({ by }) => {
        const { lines } = model.transition
        const at = lines.findIndex(({ id }) => id === model.selectedLineId)
        const next = lines[at < 0 ? 0 : at + by]
        return next === undefined ? model : pick(next.id)
      },
      EditedSlot: ({ slotId, value }) =>
        hasSlot(model, spec, slotId)
          ? // What was said about the last answer isn't about this one.
            $.evolve({
              slotValues: { ...model.slotValues, [slotId]: value },
              slotResults: without(model.slotResults, slotId),
              said: ""
            })
          : model,
      SubmittedSlot: ({ slotId }) => {
        if (!hasSlot(model, spec, slotId)) return model
        const result = evaluateSlotAnswer(spec, model.stepIndex, slotId, model.slotValues[slotId] ?? "")
        const { value, verdict } = result
        if (verdict === "empty") return model
        const slotResults = { ...model.slotResults, [slotId]: result }
        return $.evolve({ slotResults, said: resultWords(result) }).emit(
          CodeMorphEvents.Answered({ slotId, value, verdict })
        )
      },
      ToggledDiff: () => $.evolve({ showDiffGutter: !model.showDiffGutter }),
      // A page that asks for less motion gets it, whatever the device says.
      ChangedMotion: ({ reduced }) => $.evolve({ reducedMotion: $.props.reducedMotion === true || reduced })
    })
  },
  subscriptions: ({ props: { at } }) => [
    at !== undefined &&
      Subscription.make("clock", [at], ([index]) => Stream.succeed(CodeMorphMessage.FollowedClock({ index })))
  ]
})

export interface CodeMorphOptions<M> extends CodeMorphProps {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly onStep?: (index: number) => M
  /** A line was picked, or let go of. */
  readonly onPick?: (lineId: string | null) => M
  readonly onAnswer?: (answer: { readonly slotId: string; readonly value: string; readonly verdict: SlotVerdict }) => M
}
