/** A line of points in time, and a walk through code. */
import type { CodeWalkOptions, CodeWalkScene, TimelineOptions, TimelineScene } from "@tutor/ui/session-stage/logic"
import { codeText, withEdits } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { CodeWalk, Timeline } from "@tutor/ui/session-stage/web"
import { DateTime } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import {
  menuOf,
  pickAxis,
  pickedIn,
  picking,
  SESSION_SURFACES,
  STAGE_STATES,
  toStageState
} from "./cont-session-samples.exhibit.ts"
import { inTime, now } from "./samples.ts"

const dialogue: TimelineScene = {
  _tag: "Timeline",
  label: "How the dialogue goes",
  axis: "horizontal",
  points: [
    { id: "define", when: { words: "71d" }, text: "Meno says what virtue is", madeBy: "source" },
    {
      id: "stuck",
      when: { words: "80a" },
      text: "He gives up",
      detail: "Like being numbed by a torpedo fish",
      madeBy: "source",
      signal: { state: "attention" }
    },
    { id: "paradox", when: { words: "80d" }, text: "He says nobody can inquire", madeBy: "source" },
    {
      id: "turn",
      when: { words: "82b" },
      text: "The boy starts to answer",
      madeBy: "tutor",
      name: "this point",
      why: "It answers the question you asked."
    }
  ]
}

const skill: TimelineScene = {
  _tag: "Timeline",
  label: "What you said about recollection",
  axis: "vertical",
  points: [
    {
      id: "first",
      when: { at: DateTime.toUtc(inTime({ days: -12 })), form: "day" },
      text: "You said it was a kind of memory",
      madeBy: "learner"
    },
    {
      id: "second",
      when: { at: DateTime.toUtc(inTime({ days: -2 })), form: "relative" },
      text: "You told it apart from being taught",
      madeBy: "learner"
    },
    {
      id: "today",
      when: { at: DateTime.toUtc(now), form: "clock" },
      text: "You used it to answer Meno",
      madeBy: "tutor",
      signal: { state: "agree" },
      name: "this point"
    }
  ]
}

const timelineSample = <M>(ctx: RenderContext<M>): TimelineOptions<M> => {
  const vertical = variantValue(ctx.variants, "axis", "horizontal") === "vertical"
  const ranged = variantValue(ctx.variants, "range", "none") === "shown"
  const scene = vertical ? skill : dialogue
  const ends = vertical ? { from: "first", to: "second" } : { from: "stuck", to: "paradox" }
  return {
    key: `timeline:${ctx.instance}`,
    now,
    scene: ranged ? { ...scene, range: { ...ends, text: "Here he stops trying." } } : scene,
    state: toStageState(ctx.state),
    selectedId: pickedIn(ctx),
    onPress: picking(ctx),
    menu: menuOf(ctx)
  }
}

export const timelineExhibit = defineExhibit({
  id: "session-timeline",
  title: "Timeline",
  group: "Session",
  kind: "component",
  summary: "Points in order, in the source's own places or in the learner's time. A narrow window runs it down.",
  code: ['Timeline(h, { key: "timeline", scene, now, state: "focusing" })'],
  variants: [
    {
      key: "axis",
      label: "Axis",
      defaultValue: "horizontal",
      options: [
        { value: "horizontal", label: "Horizontal" },
        { value: "vertical", label: "Vertical" }
      ]
    },
    {
      key: "range",
      label: "Range",
      defaultValue: "none",
      options: [
        { value: "none", label: "None" },
        { value: "shown", label: "Shown" }
      ]
    },
    pickAxis("picked", "Pressed", [{ value: "stuck", label: "80a" }]),
    pickAxis("menu", "Menu open", [{ value: "turn", label: "The tutor's" }])
  ],
  states: STAGE_STATES,
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => Timeline(h, timelineSample(ctx)),
  renderNative: (h, ctx) => Ios.Timeline(h, timelineSample(ctx))
})

const code: CodeWalkScene = {
  _tag: "CodeWalk",
  label: "When a review comes next",
  firstLine: 12,
  lines: [
    {
      tokens: [
        { kind: "keyword", text: "const" },
        { kind: "plain", text: " nextReview = (strength: " },
        { kind: "name", text: "number" },
        { kind: "plain", text: ") => {" }
      ]
    },
    { tokens: [{ kind: "comment", text: "  // The day it falls to 90%" }] },
    { tokens: [{ kind: "plain", text: "  return strength * 2" }], signal: { state: "attention" } },
    { tokens: [{ kind: "plain", text: "}" }] }
  ],
  note: {
    line: 14,
    part: {
      id: "note",
      text: "This doubles the wait, however well it's known.",
      madeBy: "tutor",
      name: "this note"
    }
  }
}

const edited = codeText(code).replace("strength * 2", "strength * 0.15")

const codeSample = <M>(ctx: RenderContext<M>): CodeWalkOptions<M> => {
  const shared = { key: `code:${ctx.instance}`, menu: menuOf(ctx) }
  switch (ctx.state) {
    case "editing":
    case "changed":
    case "sending":
    case "not-sent":
      return {
        ...shared,
        scene: code,
        mode: "edit",
        value: ctx.state === "editing" ? codeText(code) : edited,
        sending: ctx.state === "sending",
        error: ctx.state === "not-sent" ? "It didn't send. Your code is still here." : undefined,
        onUpdate: () => ctx.onSync({ state: "changed" }),
        onReset: ctx.onSync({ state: "editing" }),
        onSubmit: ctx.onSync({ state: "submitted" })
      }
    case "submitted":
      return { ...shared, scene: withEdits(code, edited), mode: "read" }
    default:
      return {
        ...shared,
        scene: code,
        mode: "read",
        state: toStageState(ctx.state),
        selectedId: pickedIn(ctx),
        onPress: picking(ctx)
      }
  }
}

export const codeWalkSceneExhibit = defineExhibit({
  id: "code-walk-scene",
  title: "Code walk",
  group: "Session",
  kind: "component",
  summary: "Code to read line by line, or to change as an answer. The lines the learner changes are drawn as theirs.",
  code: ['CodeWalk(h, { key: "code", scene, mode: "edit", value, onUpdate, onReset, onSubmit })'],
  variants: [
    pickAxis("picked", "Pressed", [{ value: "14", label: "Line 14" }]),
    pickAxis("menu", "Menu open", [{ value: "note", label: "The tutor's note" }])
  ],
  states: [
    ...STAGE_STATES,
    { id: "editing", label: "Editing", description: "The same code in a field. There's nothing to send yet." },
    { id: "changed", label: "Changed", description: "It can be sent now, or started over." },
    { id: "sending", label: "Sending", description: "It's on its way." },
    { id: "not-sent", label: "Not sent", description: "It says so, and keeps the code." },
    { id: "submitted", label: "Submitted", description: "The changed line is the learner's own." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => CodeWalk(h, codeSample(ctx)),
  renderNative: (h, ctx) => Ios.CodeWalk(h, codeSample(ctx))
})
