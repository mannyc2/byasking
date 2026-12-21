import "@tutor/ui/dashboard.css"
import type { SkillMapMode, SkillMapOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { SkillMap } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { mapEdges, mapSkills } from "./cont-dashboard-samples.exhibit.ts"
import { now } from "./samples.ts"

/** Pointing at a skill traces its chain: the gallery holds Recollection traced, between what it builds on and opens. */
const TRACED = "recollection"

const modeOf = (state: string): SkillMapMode =>
  state === "placing" ? "placing" : state === "editing" || state === "menu" ? "editing" : "view"

const skillMap = <M>(ctx: RenderContext<M>): SkillMapOptions<M> => ({
  key: `map:${ctx.instance}`,
  label: "The skills of Plato's Meno",
  layout: variantValue(ctx.variants, "layout", "graph") === "outline" ? "outline" : "graph",
  mode: modeOf(ctx.state),
  now,
  skills: mapSkills(ctx.state === "placing"),
  edges: mapEdges,
  menu: {
    open: ctx.state === "menu" ? "square" : null,
    onToggle: (_, open) => ctx.onSync({ state: open ? "menu" : "editing" }),
    onPick: () => ctx.onSync({ state: "editing" })
  },
  trace: {
    skill: ctx.state === "tracing" ? TRACED : null,
    onTrace: (skill) => ctx.onSync({ state: skill === null ? "view" : "tracing" })
  }
})

export const skillMapExhibit = defineExhibit({
  id: "skill-map",
  title: "SkillMap",
  group: "Components",
  kind: "component",
  summary: "A course's skills in the order they build. The learner's own are dashed and never filled.",
  code: ['SkillMap(h, { key, label, layout: "outline", mode: "editing", now, skills, edges, menu, trace })'],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "graph",
      options: [
        { value: "graph", label: "Graph" },
        { value: "outline", label: "Rows" }
      ]
    }
  ],
  states: [
    {
      id: "view",
      label: "Looking",
      description: "Each skill but a locked one links to its page. Due carries the highlighter."
    },
    {
      id: "tracing",
      label: "Tracing a skill",
      description: "Pointing at a skill lights what it builds on and what it opens. The rest steps back."
    },
    {
      id: "placing",
      label: "Finding the level",
      description: "The tutor checks where the learner is, one skill at a time."
    },
    {
      id: "editing",
      label: "Editing",
      description: "No links. Each skill has its menu, and the learner's changes are dashed."
    },
    { id: "menu", label: "A menu open", description: "The learner's own skill offers Edit and Remove." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) => SkillMap(h, skillMap(ctx)),
  renderNative: (h, ctx) => IosUi.SkillMap(h, skillMap(ctx))
})
