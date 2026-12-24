/** The stage's frame, and the argument map on it. */
import type { ArgumentMapOptions, ArgumentMapScene, StageOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ArgumentMap, Stage } from "@tutor/ui/session-stage/web"
import * as IosUi from "@tutor/ui/native"
import { Caption } from "@tutor/ui/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed, drawn } from "../core/draw.ts"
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
  STAGE_STATES,
  stageStateOf
} from "./cont-session-samples.ts"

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

const stageSample = (ctx: Ctx) => {
  const state = ctx.stateIn(["held"]) ?? stageStateOf(ctx)
  const stage: StageOptions = {
    label: "Meno's argument",
    state,
    size: ctx.option("size", ["full", "compact"])
  }
  const map: ArgumentMapOptions<Sync> = {
    key: ctx.key("map"),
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
  summary: "The frame around the thing being worked on, with the tutor's words at its foot.",
  code: ['Stage(h, { label: "Meno\'s argument", state: "focusing" }, scene, captions)'],
  variants: [axis("size", "Size", { full: "Full", compact: "Compact" }), premiseAxis],
  states: {
    ...STAGE_STATES,
    held: ["Held", "The session is open somewhere else, so the picture is only to look at."]
  },
  defaultViewport: "desktop",
  ...composed(({ draw }, ctx) => {
    const { caption, map, stage } = stageSample(ctx)
    return draw(
      Stage<Sync>,
      Ios.Stage,
      stage,
      draw(ArgumentMap<Sync>, Ios.ArgumentMap, map),
      draw(Caption<Sync>, IosUi.Caption, caption)
    )
  })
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

const mapSample = (ctx: Ctx): ArgumentMapOptions<Sync> => {
  const layout = ctx.option("layout", ["converging", "chain", "graph"])
  const scene: ArgumentMapScene = layout === "graph" ? linked : { ...focused, layout }
  const withExample = ctx.variants["example"] === "shown"
  const key = ctx.key("map")
  return {
    key,
    scene: withExample ? { ...scene, additions: [{ under: "p1", part: example }] } : scene,
    state: stageStateOf(ctx),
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
            onChange: () => ctx.stay
          }
        : undefined
  }
}

export const argumentMapExhibit = defineExhibit({
  id: "argument-map",
  title: "Argument map",
  group: "Session",
  summary:
    "Premises and what they lead to. What the learner adds sits under the part it speaks to, dashed and never filled.",
  code: ['ArgumentMap(h, { key: "map", scene, state: "answering", selectedId, onPress })'],
  variants: [
    axis("layout", "Layout", { converging: "Converging", chain: "Chain", graph: "Graph" }),
    axis("example", "Learner's example", { shown: "Shown", none: "None" }),
    premiseAxis,
    menuAxis
  ],
  states: STAGE_STATES,
  defaultViewport: "desktop",
  ...drawn(ArgumentMap<Sync>, Ios.ArgumentMap, mapSample)
})
