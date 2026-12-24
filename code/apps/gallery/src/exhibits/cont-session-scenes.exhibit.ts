/** A line of points in time, and a walk through code. */
import type { CodeWalkOptions, CodeWalkScene, TimelineOptions, TimelineScene } from "@tutor/ui/session-stage/logic"
import { codeText, withEdits } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { CodeWalk, Timeline } from "@tutor/ui/session-stage/web"
import { DateTime } from "effect"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { menuOf, pickAxis, pickedIn, picking, STAGE_STATES, stageStateOf } from "./cont-session-samples.ts"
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

const timelineSample = (ctx: Ctx): TimelineOptions<Sync> => {
  const vertical = ctx.variants["axis"] === "vertical"
  const ranged = ctx.variants["range"] === "shown"
  const scene = vertical ? skill : dialogue
  const ends = vertical ? { from: "first", to: "second" } : { from: "stuck", to: "paradox" }
  return {
    key: ctx.key("timeline"),
    now,
    scene: ranged ? { ...scene, range: { ...ends, text: "Here he stops trying." } } : scene,
    state: stageStateOf(ctx),
    selectedId: pickedIn(ctx),
    onPress: picking(ctx),
    menu: menuOf(ctx)
  }
}

export const timelineExhibit = defineExhibit({
  id: "session-timeline",
  title: "Timeline",
  group: "Session",
  summary: "Points in order, in the source's own places or in the learner's time. A narrow window runs it down.",
  code: ['Timeline(h, { key: "timeline", scene, now, state: "focusing" })'],
  variants: [
    axis("axis", "Axis", { horizontal: "Horizontal", vertical: "Vertical" }),
    axis("range", "Range", { none: "None", shown: "Shown" }),
    pickAxis("picked", "Pressed", [{ value: "stuck", label: "80a" }]),
    pickAxis("menu", "Menu open", [{ value: "turn", label: "The tutor's" }])
  ],
  states: STAGE_STATES,
  defaultViewport: "desktop",
  ...drawn(Timeline<Sync>, Ios.Timeline, timelineSample)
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

const codeSample = (ctx: Ctx): CodeWalkOptions<Sync> => {
  const shared = { key: ctx.key("code"), menu: menuOf(ctx) }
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
        onUpdate: () => ctx.to("changed"),
        onReset: ctx.to("editing"),
        onSubmit: ctx.to("submitted")
      }
    case "submitted":
      return { ...shared, scene: withEdits(code, edited), mode: "read" }
    default:
      return {
        ...shared,
        scene: code,
        mode: "read",
        state: stageStateOf(ctx),
        selectedId: pickedIn(ctx),
        onPress: picking(ctx)
      }
  }
}

export const codeWalkSceneExhibit = defineExhibit({
  id: "code-walk-scene",
  title: "Code walk",
  group: "Session",
  summary: "Code to read line by line, or to change as an answer. The lines the learner changes are drawn as theirs.",
  code: ['CodeWalk(h, { key: "code", scene, mode: "edit", value, onUpdate, onReset, onSubmit })'],
  variants: [
    pickAxis("picked", "Pressed", [{ value: "14", label: "Line 14" }]),
    pickAxis("menu", "Menu open", [{ value: "note", label: "The tutor's note" }])
  ],
  states: {
    ...STAGE_STATES,
    editing: ["Editing", "The same code in a field. There's nothing to send yet."],
    changed: ["Changed", "It can be sent now, or started over."],
    sending: ["Sending", "It's on its way."],
    "not-sent": ["Not sent", "It says so, and keeps the code."],
    submitted: ["Submitted", "The changed line is the learner's own."]
  },
  defaultViewport: "desktop",
  ...drawn(CodeWalk<Sync>, Ios.CodeWalk, codeSample)
})
