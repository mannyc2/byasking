/** Answers that are picked and not typed. */
import type { Confidence } from "@tutor/domain"
import type { ChoiceAnswerOptions, ChoiceAnswerState, ConfidencePickerOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ChoiceAnswer, ConfidencePicker } from "@tutor/ui/session-stage/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { SESSION_SURFACES } from "./cont-session-samples.exhibit.ts"

const choices = [
  { value: "taught", label: "He was taught it", detail: "Socrates told him the answer" },
  { value: "recalled", label: "He recalled it", detail: "It was in him before the questions" },
  { value: "guessed", label: "He guessed it", detail: "He was right by luck" }
]

const answerState = (state: string, value: string): ChoiceAnswerState =>
  state === "picked"
    ? { _tag: "Picked", value }
    : state === "submitted"
      ? { _tag: "Submitted", value }
      : { _tag: "Idle" }

export const choiceSample = <M>(ctx: RenderContext<M>): ChoiceAnswerOptions<M> => ({
  key: `choice:${ctx.instance}`,
  label: "How did the boy come to know it?",
  form: variantValue(ctx.variants, "form", "onStage") === "list" ? "list" : "onStage",
  choices,
  state: answerState(ctx.state, variantValue(ctx.variants, "picked", "recalled")),
  onPick: (value) => ctx.onSync({ state: "picked", variants: { ...ctx.variants, picked: value } }),
  onSubmit: ctx.onSync({ state: "submitted" })
})

export const choiceAnswerExhibit = defineExhibit({
  id: "choice-answer",
  title: "Choice answer",
  group: "Session",
  kind: "component",
  summary: "A few answers to pick from, as parts of the stage or as a list. Once sent, the pick is the learner's own.",
  code: [
    'ChoiceAnswer(h, { key: "choice", label, form: "onStage", choices, state: { _tag: "Idle" }, onPick, onSubmit })'
  ],
  variants: [
    {
      key: "form",
      label: "Form",
      defaultValue: "onStage",
      options: [
        { value: "onStage", label: "On the stage" },
        { value: "list", label: "List" }
      ]
    },
    {
      key: "picked",
      label: "Pick",
      defaultValue: "recalled",
      options: choices.map(({ label, value }) => ({ value, label }))
    }
  ],
  states: [
    { id: "idle", label: "Idle", description: "Nothing is picked, so there's nothing to send." },
    { id: "picked", label: "Picked", description: "An ink ring, and Send is ready." },
    { id: "submitted", label: "Submitted", description: "Dashed, and the others step back." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => ChoiceAnswer(h, choiceSample(ctx)),
  renderNative: (h, ctx) => Ios.ChoiceAnswer(h, choiceSample(ctx))
})

const toConfidence = (value: string): Confidence => (value === "low" || value === "high" ? value : "medium")

const confidenceSample = <M>(ctx: RenderContext<M>): ConfidencePickerOptions<M> => ({
  key: `confidence:${ctx.instance}`,
  state:
    ctx.state === "picked"
      ? { _tag: "Picked", confidence: toConfidence(variantValue(ctx.variants, "confidence", "medium")) }
      : { _tag: "Asking" },
  onPick: (confidence) => ctx.onSync({ state: "picked", variants: { ...ctx.variants, confidence } }),
  onSkip: ctx.state === "required" ? undefined : ctx.onSync({ state: "asking" })
})

export const confidencePickerExhibit = defineExhibit({
  id: "confidence-picker",
  title: "Confidence picker",
  group: "Session",
  kind: "component",
  summary: "How sure the learner is, asked before they hear whether they're right.",
  code: ['ConfidencePicker(h, { key: "confidence", state: { _tag: "Asking" }, onPick, onSkip })'],
  variants: [
    {
      key: "confidence",
      label: "Confidence",
      defaultValue: "medium",
      options: [
        { value: "low", label: "Low" },
        { value: "medium", label: "Medium" },
        { value: "high", label: "High" }
      ]
    }
  ],
  states: [
    { id: "asking", label: "Asking", description: "It can be skipped." },
    { id: "picked", label: "Picked", description: "There's nothing left to skip." },
    { id: "required", label: "No skip", description: "For a check that needs it." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "mcp",
  renderWeb: (h, ctx) => ConfidencePicker(h, confidenceSample(ctx)),
  renderNative: (h, ctx) => Ios.ConfidencePicker(h, confidenceSample(ctx))
})
