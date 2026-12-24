/** Answers that are picked and not typed. */
import type { ChoiceAnswerOptions, ChoiceAnswerState } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ChoiceAnswer, ConfidencePicker } from "@tutor/ui/session-stage/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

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

export const choiceSample = (ctx: Ctx): ChoiceAnswerOptions<Sync> => ({
  key: ctx.key("choice"),
  label: "How did the boy come to know it?",
  form: ctx.option("form", ["onStage", "list"]),
  choices,
  state: answerState(ctx.state, ctx.variants["picked"] ?? "recalled"),
  onPick: (value) => ctx.onSync({ state: "picked", variants: { ...ctx.variants, picked: value } }),
  onSubmit: ctx.to("submitted")
})

export const choiceAnswerExhibit = defineExhibit({
  id: "choice-answer",
  title: "Choice answer",
  group: "Session",
  summary: "A few answers to pick from, as parts of the stage or as a list. Once sent, the pick is the learner's own.",
  code: [
    'ChoiceAnswer(h, { key: "choice", label, form: "onStage", choices, state: { _tag: "Idle" }, onPick, onSubmit })'
  ],
  variants: [
    axis("form", "Form", { onStage: "On the stage", list: "List" }),
    axis("picked", "Pick", choices, "recalled")
  ],
  states: {
    idle: ["Idle", "Nothing is picked, so there's nothing to send."],
    picked: ["Picked", "An ink ring, and Send is ready."],
    submitted: ["Submitted", "Dashed, and the others step back."]
  },
  defaultViewport: "desktop",
  ...drawn(ChoiceAnswer<Sync>, Ios.ChoiceAnswer, choiceSample)
})

export const confidencePickerExhibit = defineExhibit({
  id: "confidence-picker",
  title: "Confidence picker",
  group: "Session",
  summary: "How sure the learner is, asked before they hear whether they're right.",
  code: ['ConfidencePicker(h, { key: "confidence", state: { _tag: "Asking" }, onPick, onSkip })'],
  variants: [axis("confidence", "Confidence", { low: "Low", medium: "Medium", high: "High" }, "medium")],
  states: {
    asking: ["Asking", "It can be skipped."],
    picked: ["Picked", "There's nothing left to skip."],
    required: ["No skip", "For a check that needs it."]
  },
  defaultViewport: "mcp",
  ...drawn(ConfidencePicker<Sync>, Ios.ConfidencePicker, (ctx) => ({
    key: ctx.key("confidence"),
    state:
      ctx.state === "picked"
        ? { _tag: "Picked" as const, confidence: ctx.option("confidence", ["medium", "low", "high"]) }
        : { _tag: "Asking" as const },
    onPick: (confidence) => ctx.onSync({ state: "picked", variants: { ...ctx.variants, confidence } }),
    onSkip: ctx.state === "required" ? undefined : ctx.to("asking")
  }))
})
