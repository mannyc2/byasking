/** A course's skills and the order they build on each other, with where the learner is in each. */
import type { GraphEdge, GraphOptions, Signal } from "@tutor/design-system/options"
import type { Level } from "@tutor/domain"
import type { DateTime } from "effect"
import type { ItemAction, ItemMenuOptions } from "../item-menu/item-menu.logic.ts"

export type SkillState = "locked" | "in_progress" | "due" | "at_target" | "mastered" | "placing"

export interface MapSkill {
  /** Stable, and unique in the map. */
  readonly key: string
  readonly name: string
  /** The skill's page. */
  readonly href?: string
  readonly state: SkillState
  readonly level: Level
  readonly target?: Level
  /** The next review. `null` when none is planned. */
  readonly due: DateTime.DateTime | null
  /** The learner added it or changed it, so it's drawn as theirs. */
  readonly own?: boolean
}

/** `from` comes first, and `to` builds on it. */
export interface MapEdge {
  readonly from: string
  readonly to: string
}

/** `graph` draws the order. `outline` is rows, for a phone and for anyone who'd rather read than look. */
export type SkillMapLayout = "graph" | "outline"

/** `placing` is while the first checks find the learner's level. `editing` is the map's owner changing it. */
export type SkillMapMode = "view" | "placing" | "editing"

export interface SkillMapOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it's the map of: "Skills in Plato's Meno". */
  readonly label: string
  readonly layout?: SkillMapLayout
  readonly mode?: SkillMapMode
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly skills: ReadonlyArray<MapSkill>
  readonly edges: ReadonlyArray<MapEdge>
  /** Each skill's menu, while editing. The page owns which one is open. */
  readonly menu?: {
    readonly open: string | null
    readonly onToggle: (skill: string, open: boolean) => M
    readonly onPick: (skill: string, action: ItemAction) => M
  }
}

const stateWords: Record<SkillState, string> = {
  locked: "Locked until what it needs is learned",
  in_progress: "Learning",
  due: "Due for review",
  at_target: "At your target",
  mastered: "Mastered",
  placing: "Checking your level now"
}

export const skillStateWords = (state: SkillState): string => stateWords[state]

/**
 * The learner's own changes are dashed and never filled, so a skill of theirs that's due carries the highlighter on
 * its words instead. A locked skill has no signal: it's muted text.
 */
export const skillSignal = (skill: Pick<MapSkill, "state" | "own">): Signal | undefined => {
  if (skill.own === true) return { state: "own" }
  if (skill.state === "due") return { state: "attention" }
  return skill.state === "mastered" ? { state: "agree" } : undefined
}

/** The highlighter for the words, where the skill itself can't carry it. */
export const stateMark = (skill: Pick<MapSkill, "state" | "own">): Signal | undefined =>
  skill.own === true && skill.state === "due" ? { state: "attention" } : undefined

/** Names joined as a sentence says them: "A", "A and B", "A, B and C". */
const andList = (names: ReadonlyArray<string>): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`

const nameOf = (skills: ReadonlyArray<MapSkill>, key: string) => skills.find((skill) => skill.key === key)?.name ?? key

/** What a skill builds on, in words: "Needs Recollection and Virtue". `undefined` for a first skill. */
export const needsWords = <M>(o: Pick<SkillMapOptions<M>, "skills" | "edges">, skill: string): string | undefined => {
  const before = o.edges.filter(({ to }) => to === skill).map(({ from }) => nameOf(o.skills, from))
  return before.length === 0 ? undefined : `Needs ${andList(before)}`
}

/** The map as the graph primitive takes it, with each edge said in words for screen readers. */
export const skillGraph = <M>(o: SkillMapOptions<M>): GraphOptions => ({
  label: o.label,
  nodes: o.skills.map(({ key }) => key),
  edges: o.edges.map(({ from, to }): GraphEdge => ({
    from,
    to,
    words: `${nameOf(o.skills, from)} comes before ${nameOf(o.skills, to)}`
  }))
})

const modeWords: Record<SkillMapMode, string | undefined> = {
  view: undefined,
  placing: "Finding where you are. Each skill fills in once the tutor has checked it.",
  editing: "Your changes are drawn dashed. Each skill's menu has the rest."
}

export const skillMapModeWords = (mode: SkillMapMode): string | undefined => modeWords[mode]

/** A skill is a link only while nothing else is going on, and never while it's locked. */
export const skillHref = (mode: SkillMapMode, skill: Pick<MapSkill, "href" | "state">): string | undefined =>
  mode === "view" && skill.state !== "locked" ? skill.href : undefined

/** The menu of one skill while editing: tutor-made skills offer why, learner-made ones edit. */
export const skillMenu = <M>(o: SkillMapOptions<M>, skill: MapSkill): ItemMenuOptions<M> | undefined => {
  const { menu } = o
  if (menu === undefined || o.mode !== "editing") return undefined
  return {
    key: `${o.key}:${skill.key}`,
    name: skill.name,
    made: skill.own === true ? "learner" : "tutor",
    open: menu.open === skill.key,
    onToggle: (open) => menu.onToggle(skill.key, open),
    onPick: (action) => menu.onPick(skill.key, action)
  }
}

/** What the dashed outline means, for screen readers. */
export const OWN_SKILL_WORDS = "Added or changed by you"

/** In a row of text the marks go on words: the learner's own and mastered on the name, the highlighter on "Due". */
export const outlineMarks = (
  skill: Pick<MapSkill, "state" | "own">
): { readonly name: Signal | undefined; readonly words: Signal | undefined } => {
  const drawn = skillSignal(skill)
  return {
    name: drawn?.state === "attention" ? undefined : drawn,
    words: skill.state === "due" ? { state: "attention" } : undefined
  }
}
