/**
 * The skill map editor's rules, apart from any screen. Each step the owner takes becomes the `edit_skill_map` changes
 * that make it, checked here first, so a change the server would refuse is refused before anything is sent. The map
 * shown is the saved one with the pending steps applied the way the domain's decider applies them.
 */
import { SkillMapChange } from "@tutor/core/capabilities/skillMap"
import { Name, SkillId, type SkillSeed } from "@tutor/domain"
import { Option, Schema } from "effect"

export type Change = typeof SkillMapChange.Type
export type Seeds = ReadonlyArray<SkillSeed>

/** One step the owner took, as the changes that make it. Undo takes back a whole step. */
export const Step = Schema.Struct({ label: Schema.String, edits: Schema.Array(SkillMapChange) })
export type Step = typeof Step.Type

export type Outcome =
  | { readonly _tag: "Step"; readonly step: Step }
  | { readonly _tag: "Refused"; readonly reason: string }

const step = (label: string, edits: ReadonlyArray<Change>): Outcome => ({ _tag: "Step", step: { label, edits } })
const refuse = (reason: string): Outcome => ({ _tag: "Refused", reason })

const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/

/** The most prerequisites `edit_skill_map` takes for one skill. */
const MOST_NEEDS = 50

/** A new skill's id from its name, as `create_course` takes ids, and unlike every id already taken. */
export const slugFor = (name: string, taken: ReadonlySet<string>): SkillId => {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56)
    .replace(/-+$/, "")
  const base = SLUG.test(words) ? words : "skill"
  let id = base
  for (let n = 2; taken.has(id); n++) id = [base, n].join("-")
  return SkillId.make(id)
}

/** The name as the server stores it, or none when it would refuse it. */
const nameOf = (raw: string): Option.Option<string> => Schema.decodeOption(Name)(raw)

const BAD_NAME = "A skill's name needs a few words, at most 120 characters, with no links or markup."

const nameAt = (skills: Seeds, id: string): string => skills.find((s) => s.id === id)?.name ?? id

/** The same skills in an order that teaches every prerequisite first, moving as little as it can. */
const teachable = (skills: Seeds): Seeds => {
  const ids = new Set(skills.map((s) => s.id))
  const placed = new Set<string>()
  const ordered: Array<SkillSeed> = []
  let rest = skills
  while (rest.length > 0) {
    const next = rest.findIndex((s) => s.prerequisites.every((p) => placed.has(p) || !ids.has(p)))
    const skill = rest[next]
    if (skill === undefined) return [...ordered, ...rest]
    ordered.push(skill)
    placed.add(skill.id)
    rest = rest.filter((_, i) => i !== next)
  }
  return ordered
}

/** The map after one change, as the decider makes it. A change it would refuse leaves the map as it was. */
export const applyChange = (skills: Seeds, edit: Change): Seeds => {
  const at = "skillId" in edit ? skills.findIndex((s) => s.id === edit.skillId) : -1
  switch (edit._tag) {
    case "AddSkill": {
      const after = edit.after === null ? skills.length : skills.findIndex((s) => s.id === edit.after) + 1
      const added = { id: edit.skillId, name: edit.name, prerequisites: edit.prerequisites }
      return [...skills.slice(0, after), added, ...skills.slice(after)]
    }
    case "RenameSkill":
      return skills.map((s, i) => (i === at ? { ...s, name: edit.name } : s))
    case "UpdatePrerequisites":
      return teachable(skills.map((s, i) => (i === at ? { ...s, prerequisites: edit.prerequisites } : s)))
    case "SplitSkill": {
      const whole = skills[at]
      if (whole === undefined) return skills
      const ids = edit.into.map((p) => p.id)
      const parts = edit.into.map(({ id, name }) => ({ id, name, prerequisites: whole.prerequisites }))
      const repoint = (s: SkillSeed): SkillSeed =>
        s.prerequisites.includes(whole.id)
          ? { ...s, prerequisites: [...new Set(s.prerequisites.flatMap((p) => (p === whole.id ? ids : [p])))] }
          : s
      return teachable([...skills.slice(0, at).map(repoint), ...parts, ...skills.slice(at + 1).map(repoint)])
    }
    case "ReorderSkills": {
      const byId = new Map(skills.map((s) => [s.id, s]))
      return edit.order.flatMap((id) => Option.toArray(Option.fromUndefinedOr(byId.get(id))))
    }
  }
}

export const applySteps = (skills: Seeds, steps: ReadonlyArray<Step>): Seeds =>
  steps.flatMap(({ edits }) => edits).reduce(applyChange, skills)

/** Every change the steps make, in the order they are sent. */
export const pendingEdits = (steps: ReadonlyArray<Step>): ReadonlyArray<Change> => steps.flatMap(({ edits }) => edits)

/** The steps left once the first `sent` changes are on the server. A step half sent keeps what wasn't. */
export const dropSent = (steps: ReadonlyArray<Step>, sent: number): ReadonlyArray<Step> => {
  let left = sent
  return steps.flatMap((one) => {
    const taken = Math.min(left, one.edits.length)
    left -= taken
    return taken === one.edits.length ? [] : [{ ...one, edits: one.edits.slice(taken) }]
  })
}

export const addSkill = (skills: Seeds, raw: string): Outcome =>
  Option.match(nameOf(raw), {
    onNone: () => refuse(BAD_NAME),
    onSome: (name) => {
      const skillId = slugFor(name, new Set(skills.map((s) => s.id)))
      return step(`Added "${name}"`, [
        SkillMapChange.cases.AddSkill.make({ skillId, name, prerequisites: [], after: null })
      ])
    }
  })

export const renameSkill = (skills: Seeds, skillId: SkillId, raw: string): Outcome =>
  Option.match(nameOf(raw), {
    onNone: () => refuse(BAD_NAME),
    onSome: (name) =>
      name === nameAt(skills, skillId)
        ? refuse("That is its name already.")
        : step(`Renamed "${nameAt(skills, skillId)}"`, [SkillMapChange.cases.RenameSkill.make({ skillId, name })])
  })

/**
 * Two skills in place of one: the first keeps what the skill needed, the second needs the first, and whatever needed
 * the skill now needs the second. The server splits by giving every part the skill's needs and pointing dependents at
 * all parts, so the step sends that split and then the changes that narrow it.
 */
export const splitSkill = (skills: Seeds, skillId: SkillId, rawFirst: string, rawSecond: string): Outcome => {
  const [first, second] = [nameOf(rawFirst), nameOf(rawSecond)]
  if (Option.isNone(first) || Option.isNone(second)) return refuse(`Name both parts. ${BAD_NAME}`)
  if (first.value === second.value) return refuse("Give the two parts different names.")
  const taken = new Set(skills.map((s) => s.id))
  const a = slugFor(first.value, taken)
  const b = slugFor(second.value, new Set([...taken, a]))
  const into = [
    { id: a, name: first.value },
    { id: b, name: second.value }
  ]
  const after = applyChange(skills, SkillMapChange.cases.SplitSkill.make({ skillId, into }))
  const dependents = after.filter((s) => s.prerequisites.includes(a) && s.prerequisites.includes(b))
  return step(`Split "${nameAt(skills, skillId)}"`, [
    SkillMapChange.cases.SplitSkill.make({ skillId, into }),
    SkillMapChange.cases.UpdatePrerequisites.make({ skillId: b, prerequisites: [a] }),
    ...dependents.map((s) =>
      SkillMapChange.cases.UpdatePrerequisites.make({
        skillId: s.id,
        prerequisites: s.prerequisites.filter((p) => p !== a)
      })
    )
  ])
}

/** One place earlier or later in teaching order, never before something it needs. */
export const moveSkill = (skills: Seeds, skillId: SkillId, by: -1 | 1): Outcome => {
  const at = skills.findIndex((s) => s.id === skillId)
  const [moving, other] = [skills[at], skills[at + by]]
  if (moving === undefined || other === undefined)
    return refuse(by < 0 ? "It is first already." : "It is last already.")
  const [earlier, later] = by < 0 ? [other, moving] : [moving, other]
  if (later.prerequisites.includes(earlier.id)) {
    return refuse(`"${later.name}" needs "${earlier.name}", so it can't come before it.`)
  }
  const order = skills.map((s, i) => (i === at ? other.id : i === at + by ? moving.id : s.id))
  return step(`Moved "${moving.name}" ${by < 0 ? "up" : "down"}`, [SkillMapChange.cases.ReorderSkills.make({ order })])
}

/** The way `from` already leads to `to` through what each skill needs, or none. */
export const needsPath = (skills: Seeds, from: string, to: string): ReadonlyArray<string> | null => {
  const needs = new Map<string, ReadonlyArray<string>>(skills.map((s) => [s.id, s.prerequisites]))
  const came = new Map<string, string>([[from, from]])
  const queue = [from]
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (id === to) {
      const path = [id]
      for (let at = id; at !== from; path.unshift(at)) at = came.get(at) ?? from
      return path
    }
    for (const next of needs.get(id) ?? []) {
      if (came.has(next)) continue
      came.set(next, id)
      queue.push(next)
    }
  }
  return null
}

/** Why `skill` can't need `candidate`, in words, or null when it can. */
export const loopWords = (skills: Seeds, skill: string, candidate: string): string | null => {
  if (skill === candidate) return "A skill can't need itself."
  const path = needsPath(skills, candidate, skill)
  if (path === null) return null
  const [s, p] = [nameAt(skills, skill), nameAt(skills, candidate)]
  const chain = path
    .slice(1)
    .map((id, i) => (i === 0 ? `"${nameAt(skills, id)}"` : `which needs "${nameAt(skills, id)}"`))
    .join(", ")
  return `"${s}" can't need "${p}". "${p}" already needs ${chain}, so that would go round in a loop.`
}

/** Turns one prerequisite on or off. On is refused, with the loop in words, when it would make one. */
export const toggleNeed = (skills: Seeds, skillId: SkillId, prerequisite: SkillId): Outcome => {
  const skill = skills.find((s) => s.id === skillId)
  if (skill === undefined) return refuse("That skill isn't in the map any more.")
  const has = skill.prerequisites.includes(prerequisite)
  const loop = has ? null : loopWords(skills, skillId, prerequisite)
  if (loop !== null) return refuse(loop)
  if (!has && skill.prerequisites.length >= MOST_NEEDS) return refuse(`A skill can need at most ${MOST_NEEDS} others.`)
  const prerequisites = has
    ? skill.prerequisites.filter((p) => p !== prerequisite)
    : [...skill.prerequisites, prerequisite]
  const label = `"${skill.name}" ${has ? "no longer needs" : "needs"} "${nameAt(skills, prerequisite)}"`
  return step(label, [SkillMapChange.cases.UpdatePrerequisites.make({ skillId, prerequisites })])
}
