/** Code that morphs as the tutor talks, and the bar that plays the talking. */
import * as Native from "@effect/ui-native/Native"
import { Stack } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { CodeMorphSpec, FRAME_MS, metronomeTrack, momentOfStep, morphExamples } from "@tutor/media"
import {
  type CodeMorphModel,
  morphTimeline,
  NarrationBarModel,
  NarrationBarProps,
  NarrationMessage,
  openAt,
  startNarration,
  steppedTo
} from "@tutor/ui/media/logic"
import * as IosUi from "@tutor/ui/media/native"
import { CodeMorphComponent, NarratedMorphComponent, NarrationBar } from "@tutor/ui/media/web"
import { Effect, Schema, Stream } from "effect"
import { Subscription } from "effect/ui"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { startedFrom } from "../frame/startedFrom.ts"

const lessons: Readonly<Record<string, { readonly spec: CodeMorphSpec; readonly blank: number }>> = {
  typescript: { spec: morphExamples.typescript, blank: 3 },
  python: { spec: morphExamples.python, blank: 2 },
  sql: { spec: morphExamples.sql, blank: 2 }
}
const lessonOf = <M>({ variants }: RenderContext<M>) =>
  lessons[variantValue(variants, "lesson", "python")] ?? { spec: morphExamples.python, blank: 2 }

const lessonAxis = {
  key: "lesson",
  label: "Lesson",
  defaultValue: "python",
  options: [
    { value: "python", label: "Python" },
    { value: "typescript", label: "TypeScript" },
    { value: "sql", label: "SQL" }
  ]
}

const WebMorph = startedFrom(CodeMorphComponent)
const IosMorph = startedFrom(IosUi.CodeMorphComponent)

/** A lesson at its blank, with an answer sent. */
const answered = ({ blank, spec }: (typeof lessons)[string], isRight: boolean): CodeMorphModel => {
  const model = steppedTo(openAt(spec, 0), spec, blank)
  const slot = spec.steps[blank]?.lines.flatMap(({ slots = [] }) => slots)[0]
  if (slot === undefined) return model
  const value = isRight ? (slot.answer ?? "") : "a, a"
  const result = { slotId: slot.id, value, verdict: isRight ? "correct" : "incorrect" } as const
  const told = isRight || slot.hint === undefined ? result : { ...result, hint: slot.hint }
  return { ...model, slotValues: { [slot.id]: value }, slotResults: { [slot.id]: told } }
}

const morphOf = <M>(ctx: RenderContext<M>) => {
  const lesson = lessonOf(ctx)
  const { spec } = lesson
  const first = openAt(spec, 0)
  const from: Readonly<Record<string, CodeMorphModel>> = {
    open: first,
    changed: steppedTo(first, spec, 1),
    picked: { ...first, selectedLineId: spec.steps[0]?.lines[1]?.id ?? null },
    wrong: answered(lesson, false),
    right: answered(lesson, true),
    still: steppedTo(openAt(spec, 0, true), spec, 1)
  }
  const shown = { ...(from[ctx.state] ?? first), showDiffGutter: variantValue(ctx.variants, "marks", "on") === "on" }
  return {
    key: `morph:${ctx.instance}:${ctx.state}:${JSON.stringify(ctx.variants)}`,
    props: { from: shown, props: { spec, ...(ctx.state === "still" ? { reducedMotion: true } : {}) } }
  }
}

export const codeMorphExhibit = defineExhibit({
  id: "code-morph",
  title: "CodeMorph",
  group: "Session",
  kind: "component",
  summary: "Code that changes a step at a time. Lines slide to their new places, and the learner can fill in a blank.",
  code: ["CodeMorph(h, { key, spec, at, onStep, onPick, onAnswer })"],
  variants: [
    lessonAxis,
    {
      key: "marks",
      label: "Changes",
      defaultValue: "on",
      options: [
        { value: "on", label: "Marked" },
        { value: "off", label: "Not marked" }
      ]
    }
  ],
  states: [
    { id: "open", label: "First step", description: "The lines the step is about stand out. The others step back." },
    { id: "changed", label: "Next step", description: "What's new, changed or moved has a mark beside its number." },
    { id: "picked", label: "Line picked", description: "One line has the learner's ring. Up and down move it." },
    { id: "wrong", label: "Not quite", description: "A hint in words. Nothing the learner wrote is struck out." },
    { id: "right", label: "That's right", description: "The blank has a ring, and the check is said in words too." },
    { id: "still", label: "Less motion", description: "The next step is there at once, with the same marks." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => WebMorph(h, morphOf(ctx)),
  renderNative: (h, ctx) => IosMorph(kitHelper(h), morphOf(ctx))
})

/** Two words into the second caption, which is where the code changes. */
const placeOf = ({ durationMs, words }: ReturnType<typeof morphTimeline>, state: string): number | undefined => {
  const second = words.findIndex(({ captionIndex }) => captionIndex === 1)
  if (state === "ended") return durationMs
  return state === "playing" || state === "paused" ? (words[second + 2]?.startMs ?? 0) : undefined
}

const narrationOf = <M>(ctx: RenderContext<M>) => {
  const { spec } = lessonOf(ctx)
  const timeline = morphTimeline({ spec })
  const ms = placeOf(timeline, ctx.state)
  const shared = {
    ...(variantValue(ctx.variants, "voice", "text") === "voice"
      ? { track: metronomeTrack(timeline, `gallery/${spec.label}`) }
      : {}),
    ...(ctx.state === "playing" ? { autoPlay: true } : {}),
    ...(ctx.state === "still" ? { reducedMotion: true } : {})
  }
  const goTo = ms === undefined ? {} : { goTo: { ms, turn: 0 } }
  return {
    key: `narration:${ctx.instance}:${ctx.state}:${JSON.stringify(ctx.variants)}`,
    withCode: variantValue(ctx.variants, "stage", "code") === "code",
    spec,
    step: timeline.cues.reduce((step, cue) => (cue._tag === "Morph" && cue.atMs <= (ms ?? 0) ? cue.step : step), 0),
    shared,
    goTo,
    bar: { timeline, ...shared, ...goTo }
  }
}

const WebNarratedMorph = startedFrom(NarratedMorphComponent)

/**
 * The iOS views with their clock kept here. The preview runs a component with nothing provided to it, and the bar's
 * own player is something it's provided.
 */
const IosNarration = Native.component({
  name: "IosNarration",
  props: Schema.Struct({ bar: NarrationBarProps, spec: Schema.optional(CodeMorphSpec) }),
  model: NarrationBarModel,
  message: NarrationMessage
}).make({
  init: ($) => startNarration($.props.bar),
  update: ($, message) => IosUi.NarrationBarNoDeps.update($.model, message, $.props.bar).model,
  subscriptions: ({ model: { clock, turn } }) => [
    clock.status === "playing" &&
      Subscription.make("tick", [turn, clock.positionMs], () =>
        Stream.fromEffect(
          Effect.as(
            Effect.sleep(FRAME_MS),
            NarrationMessage.Ticked({ ms: clock.positionMs + FRAME_MS * clock.pace, turn })
          )
        )
      )
  ],
  view: (h, model) => {
    const { bar, spec } = h.props
    const { reducedMotion, timeline } = bar
    const controls = IosUi.NarrationControls(h, bar, model)
    if (spec === undefined) return controls
    return Stack(h, { gap: 6 }).children(
      IosUi.CodeMorph(h, {
        key: "code",
        spec,
        at: model.clock.currentMorphStep,
        hideCaption: true,
        reducedMotion,
        onStep: (index) => NarrationMessage.Scrubbed({ ms: momentOfStep(timeline, "Morph", index) ?? 0 })
      }),
      controls
    )
  }
})

export const narrationBarExhibit = defineExhibit({
  id: "narration-bar",
  title: "NarrationBar",
  group: "Session",
  kind: "component",
  summary: "The tutor's words as they're said, on the clock that moves the stage. With no voice they come as text.",
  code: ["NarrationBar(h, { key, timeline, track, onMove })", "NarratedMorph(h, { key, spec, track })"],
  variants: [
    {
      key: "stage",
      label: "Stage",
      defaultValue: "code",
      options: [
        { value: "code", label: "With code" },
        { value: "alone", label: "By itself" }
      ]
    },
    {
      key: "voice",
      label: "Voice",
      defaultValue: "text",
      options: [
        { value: "text", label: "Text only" },
        { value: "voice", label: "With sound" }
      ]
    },
    lessonAxis
  ],
  states: [
    { id: "ready", label: "Ready", description: "The first caption is there to read before anything plays." },
    { id: "playing", label: "Playing", description: "The word being said has ink behind it. The rest are faint." },
    { id: "paused", label: "Paused", description: "The words and the code stay where they were." },
    { id: "ended", label: "Ended", description: "The last caption stays, and play starts it again." },
    { id: "still", label: "Less motion", description: "Each caption is there whole, with its step of the code." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const { bar, goTo, key, shared, spec, step, withCode } = narrationOf(ctx)
    return withCode
      ? WebNarratedMorph(h, { key, props: { from: { step, ...goTo }, props: { spec, ...shared } } })
      : NarrationBar(h, { key, ...bar })
  },
  renderNative: (h, ctx) => {
    const { bar, key, spec, withCode } = narrationOf(ctx)
    return IosNarration(kitHelper(h), { key, props: { bar, ...(withCode ? { spec } : {}) } })
  }
})
