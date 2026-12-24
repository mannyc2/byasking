/**
 * The rules for changing a skill map, apart from any screen. What the owner asks for becomes the `edit_skill_map`
 * changes that make it, checked here first, so a change the server would refuse is refused before anything is sent. The
 * map shown is the saved one with the changes still to save applied the way the domain's decider applies them.
 */
import { SkillMapChange, type SkillMapView } from "@tutor/core/capabilities/skillMap"
import type { CourseView } from "@tutor/core/views"
import { Name, SkillId, type SkillSeed } from "@tutor/domain"
import { Option, Schema } from "effect"

export type Change = typeof SkillMapChange.Type
export type Seeds = ReadonlyArray<SkillSeed>

/** What to send for what was asked, or why it can't be done, in a sentence. */
export type Outcome =
  | { readonly _tag: "Changes"; readonly changes: ReadonlyArray<Change> }
  | { readonly _tag: "Refused"; readonly reason: string }

const changes = (list: ReadonlyArray<Change>): Outcome => ({ _tag: "Changes", changes: list })
const refuse = (reason: string): Outcome => ({ _tag: "Refused", reason })

const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/

/** The most prerequisites `edit_skill_map` takes for one skill. */
export const MOST_NEEDS = 50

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

export const applyChanges = (skills: Seeds, list: ReadonlyArray<Change>): Seeds => list.reduce(applyChange, skills)

/**
 * The newer of the course as it was read and the map as it was last saved, which the page has before it reads again.
 * A change names its version.
 */
export const latestMap = (course: CourseView, saved: SkillMapView | null): SkillMapView =>
  saved !== null && saved.version > course.version
    ? saved
    : {
        courseId: course.courseId,
        version: course.version,
        skills: course.skills.map(({ name, prerequisites, skillId }) => ({ id: skillId, name, prerequisites }))
      }

const same = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) =>
  a.length === b.length && a.every((id) => b.includes(id))

/** The skills that are new, renamed, or build on something else in `after`. */
export const touchedSkills = (before: Seeds, after: Seeds): ReadonlySet<string> => {
  const old = new Map<string, SkillSeed>(before.map((s) => [s.id, s]))
  return new Set(
    after.flatMap((s) => {
      const was = old.get(s.id)
      return was !== undefined && was.name === s.name && same(was.prerequisites, s.prerequisites) ? [] : [s.id]
    })
  )
}

/** Every skill that builds on this one, however far along. */
const buildingOn = (skills: Seeds, id: string): ReadonlySet<string> => {
  const found = new Set<string>()
  const queue = [id]
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const s of skills) {
      if (!s.prerequisites.includes(SkillId.make(next)) || found.has(s.id)) continue
      found.add(s.id)
      queue.push(s.id)
    }
  }
  return found
}

/** What a skill can build on: every other one but those that build on it, which would go round in a loop. */
export const canBuildOn = (skills: Seeds, id: string | null): Seeds => {
  if (id === null) return skills
  const later = buildingOn(skills, id)
  return skills.filter((s) => s.id !== id && !later.has(s.id))
}

/** What the owner has set in a skill's form. */
export interface Draft {
  readonly name: string
  readonly needs: ReadonlyArray<SkillId>
  /** The skill it's taught straight after. `null` for the first, `undefined` until the owner picks. */
  readonly after: SkillId | null | undefined
}

export interface Place {
  readonly after: SkillId | null
  readonly name: string
}

const FIRST = "Nothing, it comes first"

/** Where a skill can stand in the order: after everything it needs, and before everything that needs it. */
export const placesFor = (skills: Seeds, id: string | null, needs: ReadonlyArray<string>): ReadonlyArray<Place> => {
  const others = skills.filter((s) => s.id !== id)
  const last = others.reduce((at, s, i) => (needs.includes(s.id) ? i : at), -1)
  const first = id === null ? -1 : others.findIndex((s) => s.prerequisites.some((p) => p === id))
  const places = others.slice(Math.max(last, 0), first === -1 ? undefined : first)
  // A new skill is added after another one, so it can only come first on an empty map.
  const start = last === -1 && id !== null ? [{ after: null, name: FIRST }] : []
  return [...start, ...places.map((s) => ({ after: s.id, name: s.name }))]
}

/** Where it stands with nothing picked: where it is now, or last when it's new. */
export const placeNow = (skills: Seeds, id: string | null): SkillId | null => {
  const at = id === null ? skills.length : skills.findIndex((s) => s.id === id)
  return skills[at - 1]?.id ?? null
}

/** The map once the skill needs these, which can move it later. */
const withNeeds = (skills: Seeds, skillId: SkillId, prerequisites: ReadonlyArray<SkillId>): Seeds =>
  applyChange(skills, SkillMapChange.cases.UpdatePrerequisites.make({ skillId, prerequisites }))

/** Where the form's skill can go and where it would, given what it needs so far. */
export const draftPlaces = (skills: Seeds, id: SkillId | null, { after, needs }: Pick<Draft, "after" | "needs">) => {
  const ordered = id === null ? skills : withNeeds(skills, id, needs)
  const places = placesFor(ordered, id, needs)
  const picked = after === undefined ? placeNow(ordered, id) : after
  return { ordered, places, at: places.some((p) => p.after === picked) ? picked : placeNow(ordered, id) }
}

const add = (skills: Seeds, name: string, draft: Draft): Outcome => {
  const skillId = slugFor(name, new Set(skills.map((s) => s.id)))
  const { at } = draftPlaces(skills, null, draft)
  const after = at === placeNow(skills, null) ? null : at
  return changes([SkillMapChange.cases.AddSkill.make({ skillId, name, prerequisites: draft.needs, after })])
}

const edit = (skills: Seeds, skillId: SkillId, name: string, draft: Draft): Outcome => {
  const was = skills.find((s) => s.id === skillId)
  if (was === undefined) return refuse("That skill isn't in the map any more.")
  const { at, ordered } = draftPlaces(skills, skillId, draft)
  const moved = at !== placeNow(ordered, skillId)
  const others = ordered.map((s) => s.id).filter((id) => id !== skillId)
  const to = at === null ? 0 : others.indexOf(at) + 1
  return changes([
    ...(name === was.name ? [] : [SkillMapChange.cases.RenameSkill.make({ skillId, name })]),
    ...(same(was.prerequisites, draft.needs)
      ? []
      : [SkillMapChange.cases.UpdatePrerequisites.make({ skillId, prerequisites: draft.needs })]),
    ...(moved
      ? [SkillMapChange.cases.ReorderSkills.make({ order: [...others.slice(0, to), skillId, ...others.slice(to)] })]
      : [])
  ])
}

/** What saving a skill's form sends: a new skill, or only what's different about one that's there. */
export const draftChanges = (skills: Seeds, id: SkillId | null, draft: Draft): Outcome => {
  const name = nameOf(draft.name)
  if (Option.isNone(name)) return refuse(BAD_NAME)
  if (draft.needs.length > MOST_NEEDS) return refuse(`A skill can build on at most ${MOST_NEEDS} others.`)
  return id === null ? add(skills, name.value, draft) : edit(skills, id, name.value, draft)
}

/**
 * Two skills in place of one: the first keeps what the skill needed, the second needs the first, and whatever needed
 * the skill now needs the second. The server splits by giving every part the skill's needs and pointing dependents at
 * all parts, so this sends that split and then the changes that narrow it.
 */
export const splitChanges = (skills: Seeds, skillId: SkillId, rawFirst: string, rawSecond: string): Outcome => {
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
  return changes([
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

/** Names joined as a sentence says them: "A", "A and B", "A, B and C". */
const andList = (names: ReadonlyArray<string>): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`

const onWords = (skills: Seeds, needs: ReadonlyArray<string>) => andList(needs.map((id) => nameAt(skills, id)))

/** One change, as the owner reads it before it's saved. */
const wordsFor = (skills: Seeds, change: Change): string => {
  switch (change._tag) {
    case "AddSkill":
      return change.prerequisites.length === 0
        ? `Add ${change.name}`
        : `Add ${change.name}, building on ${onWords(skills, change.prerequisites)}`
    case "RenameSkill":
      return `Rename ${nameAt(skills, change.skillId)} to ${change.name}`
    case "SplitSkill":
      return `Split ${nameAt(skills, change.skillId)} into ${andList(change.into.map(({ name }) => name))}`
    case "UpdatePrerequisites":
      return change.prerequisites.length === 0
        ? `Let ${nameAt(skills, change.skillId)} build on nothing`
        : `Build ${nameAt(skills, change.skillId)} on ${onWords(skills, change.prerequisites)}`
    case "ReorderSkills":
      return "Teach the skills in a new order"
  }
}

/** Each change in words, read against the map the ones before it make, since a later one can name a skill they add. */
export const changesInWords = (skills: Seeds, list: ReadonlyArray<Change>): ReadonlyArray<string> => {
  let at = skills
  return list.map((change) => {
    const words = wordsFor(at, change)
    at = applyChange(at, change)
    return words
  })
}
