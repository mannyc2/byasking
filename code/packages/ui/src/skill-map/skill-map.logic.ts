/** A course's skills and the order they build on each other, with where the learner is in each. */
import type { GraphEdge, GraphOptions, Signal } from "@tutor/design-system/options"
import type { Level } from "@tutor/domain"
import type { DateTime } from "effect"
import type { BadgeOptions } from "../badge/badge.logic.ts"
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

/** What the map's key calls a state. Mastered and at target are both learned, so it counts them as one. */
export type SkillGroup = "learned" | "due" | "learning" | "locked"

const groups: Record<SkillState, SkillGroup> = {
  mastered: "learned",
  at_target: "learned",
  due: "due",
  in_progress: "learning",
  placing: "learning",
  locked: "locked"
}
export const skillGroup = (state: SkillState): SkillGroup => groups[state]

/** How many skills are in each group, in the order a course moves through them. An empty one is left out. */
export const skillCounts = (
  skills: ReadonlyArray<Pick<MapSkill, "state">>
): ReadonlyArray<{ readonly group: SkillGroup; readonly count: number }> =>
  (["learned", "due", "learning", "locked"] as const)
    .map((group) => ({ group, count: skills.filter(({ state }) => skillGroup(state) === group).length }))
    .filter(({ count }) => count > 0)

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
  /** Pointing at a skill on the graph lights what it builds on and what it opens. The page owns which one. */
  readonly trace?: SkillTrace<M>
  /** The skill to learn next, marked on its card. */
  readonly next?: string | undefined
  /** The map's key, whose states pick out their skills when pressed. Only the web has it. */
  readonly focus?: SkillFocus<M>
  /**
   * For a course's owner: pressing a skill opens its editor. Each skill shows its place in the order, since whoever
   * makes a course isn't looking at how far they've got in it. Only the web's map takes presses.
   */
  readonly onEdit?: (skill: string) => M
  /** The `own` skills are changes somebody proposed and nobody has saved, so none of them can be pressed yet. */
  readonly proposed?: boolean
}

export interface SkillFocus<M> {
  /** The state picked out. `null` with none. */
  readonly on: SkillGroup | null
  readonly onFocus: (on: SkillGroup | null) => M
}

export interface SkillTrace<M> {
  /** The skill pointed at or focused. `null` with none. */
  readonly skill: string | null
  /** `null` once the pointer or the focus has left it. */
  readonly onTrace: (skill: string | null) => M
}

/** Where a skill stands in the chain of the one traced. */
export type TraceRole = "active" | "upstream" | "downstream" | "apart"

const stateWords: Record<SkillState, string> = {
  locked: "Locked until what it needs is learned",
  in_progress: "Learning",
  due: "Due for review",
  at_target: "At your target",
  mastered: "Mastered",
  placing: "Checking your level now"
}

export const skillStateWords = (state: SkillState): string => stateWords[state]

/** The same in a word or two, for a card on the map. */
const shortWords: Record<SkillState, string> = {
  locked: "Locked",
  in_progress: "Learning",
  due: "Due",
  at_target: "At your target",
  mastered: "Mastered",
  placing: "Checking"
}
export const skillStateShort = (state: SkillState): string => shortWords[state]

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

/** The words over the web's map. Its owner's says what the dashes mean only while there are some. */
export const mapNote = <M>(o: Pick<SkillMapOptions<M>, "mode" | "onEdit" | "proposed">): string | undefined =>
  o.proposed === true
    ? "Dashed skills are new or changed. Nothing is saved until you apply it."
    : o.onEdit === undefined
      ? skillMapModeWords(o.mode ?? "view")
      : undefined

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

const badgeTones: Partial<Record<SkillState, BadgeOptions["tone"]>> = {
  due: "due",
  mastered: "done",
  placing: "action"
}

/** A state that needs a look or is settled wears a badge. The rest are quiet words. */
export const stateBadge = (state: SkillState): BadgeOptions | undefined => {
  const tone = badgeTones[state]
  return tone === undefined ? undefined : { label: skillStateShort(state), tone }
}

/** What needs a look now, or comes next. A card with neither says where the learner is with its ring alone. */
export const cardBadge = <M>(o: SkillMapOptions<M>, skill: MapSkill): BadgeOptions | undefined => {
  if (skill.state === "due" || skill.state === "placing") return stateBadge(skill.state)
  return o.next === skill.key ? { label: "Up next", tone: "action" } : undefined
}

/** What pressing a skill does while editing. */
export const editWords = (name: string): string => `Edit ${name}`

/** What the dashed outline means, for screen readers. */
export const OWN_SKILL_WORDS = "Added or changed by you"
const PROPOSED_WORDS = "Proposed, not saved yet"
export const ownSkillWords = ({ proposed }: Pick<SkillMapOptions<unknown>, "proposed">): string =>
  proposed === true ? PROPOSED_WORDS : OWN_SKILL_WORDS

/** Whether the map is its owner's, numbered in teaching order, rather than a learner's with their levels. */
export const showsOrder = <M>({ onEdit, proposed }: Pick<SkillMapOptions<M>, "onEdit" | "proposed">): boolean =>
  onEdit !== undefined || proposed === true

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

/** Every skill reached by following the edges one way from `start`, however far. */
const reach = (edges: ReadonlyArray<MapEdge>, start: string, forward: boolean): ReadonlySet<string> => {
  const seen = new Set<string>()
  const queue = [start]
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const { from, to } of edges) {
      const [here, there] = forward ? [from, to] : [to, from]
      if (here === next && there !== start && !seen.has(there)) {
        seen.add(there)
        queue.push(there)
      }
    }
  }
  return seen
}

/** What a skill builds on, and what builds on it, all the way along. */
export const chainOf = (edges: ReadonlyArray<MapEdge>, skill: string) => ({
  upstream: reach(edges, skill, false),
  downstream: reach(edges, skill, true)
})

/** The skill being traced, while it's on the map in view, on the graph, with nothing else going on. */
export const tracedSkill = <M>(o: SkillMapOptions<M>): MapSkill | undefined =>
  o.trace === undefined || o.layout === "outline" || (o.mode ?? "view") !== "view"
    ? undefined
    : o.skills.find(({ key }) => key === o.trace?.skill)

/** Each skill's place in the traced chain. Empty while nothing is traced. */
export const traceRoles = <M>(o: SkillMapOptions<M>): ReadonlyMap<string, TraceRole> => {
  const traced = tracedSkill(o)
  if (traced === undefined) return new Map()
  const { downstream, upstream } = chainOf(o.edges, traced.key)
  return new Map(
    o.skills.map(({ key }): [string, TraceRole] => [
      key,
      key === traced.key ? "active" : upstream.has(key) ? "upstream" : downstream.has(key) ? "downstream" : "apart"
    ])
  )
}

/** Up to three skills by name, and more as a count. */
const namesOrCount = (o: Pick<SkillMapOptions<unknown>, "skills">, keys: ReadonlySet<string>): string =>
  keys.size <= 3 ? andList([...keys].map((key) => nameOf(o.skills, key))) : `${keys.size} skills`

/** The traced chain in words, for screen readers: "Validity builds on Truth tables. It opens Soundness." */
export const traceWords = <M>(o: SkillMapOptions<M>): string => {
  const traced = tracedSkill(o)
  if (traced === undefined) return ""
  const { downstream, upstream } = chainOf(o.edges, traced.key)
  // Two sentences, since either list may have an "and" of its own.
  const opens = downstream.size > 0 ? `opens ${namesOrCount(o, downstream)}.` : undefined
  if (upstream.size === 0) return opens === undefined ? `${traced.name} stands on its own.` : `${traced.name} ${opens}`
  const builds = `${traced.name} builds on ${namesOrCount(o, upstream)}.`
  return opens === undefined ? builds : `${builds} It ${opens}`
}

/** The skills in the state the key picks out, or every skill. */
export const focusedSkills = <M>({ focus, skills }: Pick<SkillMapOptions<M>, "focus" | "skills">) =>
  focus === undefined || focus.on === null ? skills : skills.filter(({ state }) => skillGroup(state) === focus.on)
