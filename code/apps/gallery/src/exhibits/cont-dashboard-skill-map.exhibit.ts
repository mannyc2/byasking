import "@tutor/ui/dashboard.css"
import type { SkillMapMode, SkillMapOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { SkillMap } from "@tutor/ui/dashboard/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { mapEdges, mapSkills } from "./cont-dashboard-samples.ts"
import { now } from "./samples.ts"

/** Pointing at a skill traces its chain: the gallery holds Recollection traced, between what it builds on and opens. */
const TRACED = "recollection"

const NEXT = "square"

const EDITING = ["editing", "menu", "owner", "proposed"]
const modeOf = (state: string): SkillMapMode =>
  state === "placing" ? "placing" : EDITING.includes(state) ? "editing" : "view"

/** A course's owner has no levels to look at, no menu, and no key: only the skills and their order. */
const ownersMap = (
  ctx: Ctx,
  { edges, key, label, layout, mode, now: at, skills }: SkillMapOptions<Sync>
): SkillMapOptions<Sync> => ({
  key,
  label,
  ...(layout === undefined ? {} : { layout }),
  ...(mode === undefined ? {} : { mode }),
  now: at,
  skills,
  edges,
  ...(ctx.state === "proposed" ? { proposed: true } : { onEdit: () => ctx.to("owner") })
})

const skillMap = (ctx: Ctx): SkillMapOptions<Sync> => ({
  key: ctx.key("map"),
  label: "The skills of Plato's Meno",
  layout: ctx.option("layout", ["graph", "outline"]),
  mode: modeOf(ctx.state),
  now,
  skills: mapSkills(ctx.state === "placing"),
  edges: mapEdges,
  menu: {
    open: ctx.state === "menu" ? "square" : null,
    onToggle: (_, open) => ctx.to(open ? "menu" : "editing"),
    onPick: () => ctx.to("editing")
  },
  trace: {
    skill: ctx.state === "tracing" ? TRACED : null,
    onTrace: (skill) => ctx.to(skill === null ? "view" : "tracing")
  },
  next: NEXT,
  focus: {
    on: ctx.state === "focus" ? "learning" : null,
    onFocus: (on) => ctx.to(on === null ? "view" : "focus")
  }
})

export const skillMapExhibit = defineExhibit({
  id: "skill-map",
  title: "SkillMap",
  group: "Components",
  summary: "A course's skills in the order they build, laid out by effect-diagram. The learner's own are dashed.",
  code: ['SkillMap(h, { key, label, layout: "outline", mode: "editing", now, skills, edges, menu, trace })'],
  variants: [axis("layout", "Layout", { graph: "Graph", outline: "Rows" })],
  states: {
    view: ["Looking", "Each skill but a locked one links to its page. Due carries the highlighter."],
    tracing: [
      "Tracing a skill",
      "Pointing at a skill lights what it builds on and what it opens. The rest steps back."
    ],
    focus: ["Picking out a state", "The key counts each state, and pressing one picks out its skills."],
    placing: ["Finding the level", "The tutor checks where the learner is, one skill at a time."],
    owner: ["Changing a course", "Skills are numbered in teaching order, and pressing one opens its editor."],
    proposed: [
      "Changes to decide on",
      "What the assistant would change is dashed. Nothing opens until it's applied or discarded."
    ],
    editing: ["Editing", "No links. Each skill has its menu, and the learner's changes are dashed."],
    menu: ["A menu open", "The learner's own skill offers Edit and Remove."]
  },
  mcp: false,
  defaultViewport: "desktop",
  coversPage: true,
  ...drawn(SkillMap<Sync>, IosUi.SkillMap, (ctx) =>
    ctx.state === "owner" || ctx.state === "proposed" ? ownersMap(ctx, skillMap(ctx)) : skillMap(ctx)
  )
})
