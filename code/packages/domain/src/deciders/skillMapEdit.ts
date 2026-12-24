import { Equal, HashMap, Option, Result, Schema, SchemaIssue } from "effect"
import { Level } from "../check.ts"
import {
  InvalidSkillMap,
  QuotaExceeded,
  TextRejected,
  UnknownCourse,
  UnknownSkill,
  VersionConflict
} from "../errors.ts"
import type { SkillSeed, TutorEvent } from "../events.ts"
import { type CourseId, CourseVersion, SkillId } from "../ids.ts"
import { courseSkills, findSkill, type LearnerProjection } from "../projection.ts"
import { validateSkillMap } from "../skillMap.ts"
import { Name } from "../text.ts"

const Prerequisites = Schema.Array(SkillId)

/** A new skill a split makes, in place of the one it splits. */
export const SkillPart = Schema.Struct({ id: SkillId, name: Schema.String })

/**
 * One change the learner makes to their own copy of a course's skill map. Names arrive as typed and are checked as
 * {@link Name} by the decider, so a refusal names the field.
 */
export const SkillMapEdit = Schema.TaggedUnion({
  /** `after`: the skill it goes after in teaching order; null puts it last. */
  AddSkill: { skillId: SkillId, name: Schema.String, prerequisites: Prerequisites, after: Schema.NullOr(SkillId) },
  RenameSkill: { skillId: SkillId, name: Schema.String },
  /** The parts take the skill's place and its prerequisites, and every skill that needed it needs all of them. */
  SplitSkill: { skillId: SkillId, into: Schema.Array(SkillPart) },
  /** Every skill of the course, once each, prerequisites before the skills that need them. */
  ReorderSkills: { order: Schema.Array(SkillId) },
  UpdatePrerequisites: { skillId: SkillId, prerequisites: Prerequisites }
})
export type SkillMapEdit = typeof SkillMapEdit.Type

export interface EditSkillMap {
  readonly courseId: CourseId
  /** The version the learner last saw. */
  readonly expectedVersion: CourseVersion
  readonly edit: SkillMapEdit
}

/** A course's map after an edit, and the events that make it so: none, for an edit that changes nothing. */
export interface SkillMapEdited {
  readonly version: CourseVersion
  readonly skills: ReadonlyArray<SkillSeed>
  readonly events: ReadonlyArray<TutorEvent>
}

export interface SkillMapLimits {
  readonly maxSkills: number
  readonly maxPrerequisites: number
  readonly maxSplitParts: number
}

/** The same bounds `create_course` puts on a new map. */
export const defaultSkillMapLimits: SkillMapLimits = { maxSkills: 200, maxPrerequisites: 50, maxSplitParts: 10 }

export type EditSkillMapError =
  | UnknownCourse
  | UnknownSkill
  | VersionConflict
  | InvalidSkillMap
  | QuotaExceeded
  | TextRejected

type Seeds = ReadonlyArray<SkillSeed>

/** What's wrong with an edit on the map alone, whoever's it is. */
export type SkillMapEditRefused = Exclude<EditSkillMapError, UnknownCourse | VersionConflict>

const issues = SchemaIssue.makeFormatterStandardSchemaV1()

const checkName = (field: string, raw: string): Result.Result<string, TextRejected> =>
  Result.mapError(
    Schema.decodeResult(Name)(raw),
    ({ issue }) => new TextRejected({ field, reason: issues(issue).issues[0]?.message ?? "it isn't a name" })
  )

const findIndex = (skills: Seeds, skillId: SkillId): Result.Result<number, UnknownSkill> => {
  const at = skills.findIndex((s) => s.id === skillId)
  return at < 0 ? Result.fail(new UnknownSkill({ skillId })) : Result.succeed(at)
}

/**
 * The same skills in an order that teaches every prerequisite first, moving as little as it can: each place goes to the
 * first skill, in the old order, whose prerequisites are all placed. A cycle leaves the rest where they were, for
 * `validateSkillMap` to refuse.
 */
const teachable = (skills: Seeds): Seeds => {
  const ids = new Set(skills.map((s) => s.id))
  const placed = new Set<string>()
  const ordered: Array<SkillSeed> = []
  let rest = skills
  while (rest.length > 0) {
    const next = rest.findIndex((s) => s.prerequisites.every((p) => placed.has(p) || !ids.has(p)))
    if (next < 0) return [...ordered, ...rest]
    const skill = rest[next]
    if (skill === undefined) break
    ordered.push(skill)
    placed.add(skill.id)
    rest = [...rest.slice(0, next), ...rest.slice(next + 1)]
  }
  return ordered
}

/** Puts the parts where the split skill was, and points everything that needed it at all of them. */
const split = (skills: Seeds, at: number, parts: ReadonlyArray<SkillSeed>): Seeds => {
  const whole = skills[at]
  if (whole === undefined) return skills
  const ids = parts.map((p) => p.id)
  const repoint = (s: SkillSeed): SkillSeed =>
    s.prerequisites.includes(whole.id)
      ? { ...s, prerequisites: [...new Set(s.prerequisites.flatMap((p) => (p === whole.id ? ids : [p])))] }
      : s
  return [...skills.slice(0, at).map(repoint), ...parts, ...skills.slice(at + 1).map(repoint)]
}

/** The map once the edit is made, right or wrong. */
const edited = (skills: Seeds, edit: SkillMapEdit, limits: SkillMapLimits): Result.Result<Seeds, SkillMapEditRefused> =>
  Result.gen(function* () {
    switch (edit._tag) {
      case "AddSkill": {
        const name = yield* checkName("name", edit.name)
        const at = edit.after === null ? skills.length : (yield* findIndex(skills, edit.after)) + 1
        const added = { id: edit.skillId, name, prerequisites: edit.prerequisites }
        return [...skills.slice(0, at), added, ...skills.slice(at)]
      }
      case "RenameSkill": {
        const name = yield* checkName("name", edit.name)
        const at = yield* findIndex(skills, edit.skillId)
        return skills.map((s, i) => (i === at ? { ...s, name } : s))
      }
      case "UpdatePrerequisites": {
        const at = yield* findIndex(skills, edit.skillId)
        return teachable(skills.map((s, i) => (i === at ? { ...s, prerequisites: edit.prerequisites } : s)))
      }
      case "SplitSkill": {
        const at = yield* findIndex(skills, edit.skillId)
        if (edit.into.length < 2) {
          return yield* Result.fail(
            new InvalidSkillMap({ problems: [`skill ${edit.skillId} splits into fewer than two`] })
          )
        }
        if (edit.into.length > limits.maxSplitParts) {
          return yield* Result.fail(new QuotaExceeded({ quota: "parts per split", limit: limits.maxSplitParts }))
        }
        const prerequisites = skills[at]?.prerequisites ?? []
        const parts: Array<SkillSeed> = []
        for (const [i, part] of edit.into.entries()) {
          parts.push({ id: part.id, name: yield* checkName(`into.${i}.name`, part.name), prerequisites })
        }
        return teachable(split(skills, at, parts))
      }
      case "ReorderSkills": {
        const known = new Set(skills.map((s) => s.id))
        const sent = new Set(edit.order)
        const problems = [
          ...skills.filter((s) => !sent.has(s.id)).map((s) => `the order leaves out ${s.id}`),
          ...edit.order.filter((id) => !known.has(id)).map((id) => `the order names ${id}, which isn't in the map`),
          ...(sent.size < edit.order.length ? ["the order names a skill twice"] : [])
        ]
        if (problems.length > 0) return yield* Result.fail(new InvalidSkillMap({ problems }))
        const byId = new Map(skills.map((s) => [s.id, s]))
        return edit.order.flatMap((id) => Option.toArray(Option.fromUndefinedOr(byId.get(id))))
      }
    }
  })

/** Problems with the order itself: a skill taught before something it needs. */
const orderProblems = (skills: Seeds): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const problems: Array<string> = []
  for (const s of skills) {
    for (const p of s.prerequisites) if (!seen.has(p)) problems.push(`skill ${s.id} comes before ${p}, which it needs`)
    seen.add(s.id)
  }
  return problems
}

const quota = (skills: Seeds, limits: SkillMapLimits): QuotaExceeded | undefined =>
  skills.length > limits.maxSkills
    ? new QuotaExceeded({ quota: "skills per course", limit: limits.maxSkills })
    : skills.some((s) => s.prerequisites.length > limits.maxPrerequisites)
      ? new QuotaExceeded({ quota: "prerequisites per skill", limit: limits.maxPrerequisites })
      : undefined

/**
 * A skill map after one edit. It must still be valid, in an order that teaches every prerequisite first, and within the
 * limits; or this says why it isn't.
 */
export const applySkillMapEdit = (
  skills: Seeds,
  edit: SkillMapEdit,
  limits: SkillMapLimits = defaultSkillMapLimits
): Result.Result<Seeds, SkillMapEditRefused> =>
  Result.gen(function* () {
    const next = yield* edited(skills, edit, limits)
    const invalid = validateSkillMap(next)
    const problems = invalid.length > 0 ? invalid : orderProblems(next)
    if (problems.length > 0) return yield* Result.fail(new InvalidSkillMap({ problems }))
    const exceeded = quota(next, limits)
    return exceeded === undefined ? next : yield* Result.fail(exceeded)
  })

/** The parts of a split skill, each at the level it had: splitting one never costs the learner their standing. */
const placements = (state: LearnerProjection, courseId: CourseId, edit: SkillMapEdit): ReadonlyArray<TutorEvent> => {
  if (edit._tag !== "SplitSkill") return []
  const from = Level.make(0)
  const to = Option.match(findSkill(state, courseId, edit.skillId), { onNone: () => from, onSome: (s) => s.level })
  return to === from
    ? []
    : edit.into.map(({ id }) => ({ _tag: "LevelChanged", courseId, skillId: id, from, to, reason: "placement" }))
}

/**
 * Edits the learner's copy of a course's map, against the version they last saw. The log keeps it as the course enrolled
 * again, at the next version, with its whole new map. An edit that changes nothing appends nothing.
 */
export const decideEditSkillMap = (
  state: LearnerProjection,
  { courseId, edit, expectedVersion }: EditSkillMap,
  limits: SkillMapLimits = defaultSkillMapLimits
): Result.Result<SkillMapEdited, EditSkillMapError> =>
  Result.gen(function* () {
    const course = yield* Result.fromOption(HashMap.get(state.courses, courseId), () => new UnknownCourse({ courseId }))
    if (course.version !== expectedVersion) {
      return yield* Result.fail(new VersionConflict({ courseId, currentVersion: course.version }))
    }
    const before = courseSkills(state, course).map(({ name, prerequisites, skillId }) => ({
      id: skillId,
      name,
      prerequisites
    }))
    const skills = yield* applySkillMapEdit(before, edit, limits)
    if (Equal.equals(before, skills)) return { version: course.version, skills, events: [] }
    const version = CourseVersion.make(course.version + 1)
    const enrolled: TutorEvent = { _tag: "Enrolled", courseId, title: course.title, version, skills }
    return { version, skills, events: [enrolled, ...placements(state, courseId, edit)] }
  })
