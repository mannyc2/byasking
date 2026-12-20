/** The stage's frame, and the argument map on it. */
import type { ArgumentMapOptions, ArgumentMapScene, StageOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ArgumentMap, Stage } from "@tutor/ui/session-stage/web"
import * as IosUi from "@tutor/ui/native"
import { Caption } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { READINGS } from "./session-stage.beats.ts"
import {
  argument,
  beat,
  example,
  menuOf,
  pickAxis,
  pickedIn,
  picking,
  reading,
  SESSION_SURFACES,
  STAGE_STATES,
  toStageState
} from "./cont-session-samples.exhibit.ts"

const HELD = {
  id: "held",
  label: "Held",
  description: "The session is open somewhere else, so the picture is only to look at."
}

const premiseAxis = pickAxis("picked", "Pressed", [
  { value: "p1", label: "Premise 1" },
  { value: "p3", label: "Premise 3" }
])

const menuAxis = pickAxis("menu", "Menu open", [{ value: "example", label: "The learner's" }])

const focused: ArgumentMapScene = {
  ...argument,
  premises: argument.premises.map((premise) =>
    premise.id === "p1" ? { ...premise, signal: { link: "link1" } } : premise
  )
}

const stageSample = <M>(ctx: RenderContext<M>) => {
  const held = ctx.state === HELD.id
  const state = held ? "held" : toStageState(ctx.state)
  const stage: StageOptions = {
    label: "Meno's argument",
    state,
    size: variantValue(ctx.variants, "size", "full") === "compact" ? "compact" : "full"
  }
  const map: ArgumentMapOptions<M> = {
    key: `map:${ctx.instance}`,
    scene: focused,
    state,
    selectedId: pickedIn(ctx),
    onPress: picking(ctx)
  }
  return { stage, map, caption: { says: beat.says, voice: state === "replaying" ? "earlier" : "said" } as const }
}

export const stageExhibit = defineExhibit({
  id: "session-stage-frame",
  title: "Stage",
  group: "Session",
  kind: "component",
  summary: "The frame around the thing being worked on, with the tutor's words at its foot.",
  code: ['Stage(h, { label: "Meno\'s argument", state: "focusing" }, scene, captions)'],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "compact", label: "Compact" }
      ]
    },
    premiseAxis
  ],
  states: [...STAGE_STATES, HELD],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const { caption, map, stage } = stageSample(ctx)
    return Stage(h, stage, ArgumentMap(h, map), Caption(h, caption))
  },
  renderNative: (h, ctx) => {
    const { caption, map, stage } = stageSample(ctx)
    return Ios.Stage(h, stage, Ios.ArgumentMap(h, map), IosUi.Caption(h, caption))
  }
})

/** Premises that don't all lead straight to the conclusion, with an objection to one of them. */
const linked: ArgumentMapScene = {
  ...argument,
  layout: "graph",
  premises: [...focused.premises, reading],
  edges: [
    { from: "p1", to: "p2" },
    { from: "p1", to: "p3" },
    { from: "reading", to: "p1", against: true },
    { from: "p2", to: "conclusion" },
    { from: "p3", to: "conclusion" }
  ]
}

const mapSample = <M>(ctx: RenderContext<M>): ArgumentMapOptions<M> => {
  const layout = variantValue(ctx.variants, "layout", "converging")
  const scene: ArgumentMapScene =
    layout === "graph" ? linked : { ...focused, layout: layout === "chain" ? "chain" : "converging" }
  const withExample = variantValue(ctx.variants, "example", "shown") === "shown"
  const key = `map:${ctx.instance}`
  return {
    key,
    scene: withExample ? { ...scene, additions: [{ under: "p1", part: example }] } : scene,
    state: toStageState(ctx.state),
    selectedId: pickedIn(ctx),
    onPress: picking(ctx),
    menu: menuOf(ctx),
    guess:
      withExample && ctx.state === "resting"
        ? {
            under: "p1",
            key: `${key}:guess`,
            lead: "I read your example as",
            value: "half",
            readings: READINGS,
            onChange: () => ctx.onSync({})
          }
        : undefined
  }
}

export const argumentMapExhibit = defineExhibit({
  id: "argument-map",
  title: "Argument map",
  group: "Session",
  kind: "component",
  summary:
    "Premises and what they lead to. What the learner adds sits under the part it speaks to, dashed and never filled.",
  code: ['ArgumentMap(h, { key: "map", scene, state: "answering", selectedId, onPress })'],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "converging",
      options: [
        { value: "converging", label: "Converging" },
        { value: "chain", label: "Chain" },
        { value: "graph", label: "Graph" }
      ]
    },
    {
      key: "example",
      label: "Learner's example",
      defaultValue: "shown",
      options: [
        { value: "shown", label: "Shown" },
        { value: "none", label: "None" }
      ]
    },
    premiseAxis,
    menuAxis
  ],
  states: STAGE_STATES,
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => ArgumentMap(h, mapSample(ctx)),
  renderNative: (h, ctx) => Ios.ArgumentMap(h, mapSample(ctx))
})
