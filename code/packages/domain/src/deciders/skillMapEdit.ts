import { HashMap, Option, Result, Schema, SchemaIssue } from "effect"
import {
  InvalidSkillMap,
  QuotaExceeded,
  TextRejected,
  UnknownCourse,
  UnknownSkill,
  VersionConflict
} from "../errors.ts"
import { SkillSeed } from "../events.ts"
import { CourseId, CourseVersion, SkillId } from "../ids.ts"
import { courseSkills, type LearnerProjection } from "../projection.ts"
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

/**
 * The map after an edit, whole, at the next version: what the course's skills become. `carried` says which new skills
 * take over a split skill's history, so a fold can keep the learner's level with them.
 */
export const SkillMapEdited = Schema.TaggedStruct("SkillMapEdited", {
  courseId: CourseId,
  from: CourseVersion,
  version: CourseVersion,
  skills: Schema.Array(SkillSeed),
  added: Schema.Array(SkillId),
  removed: Schema.Array(SkillId),
  carried: Schema.Array(Schema.Struct({ from: SkillId, to: Schema.Array(SkillId) }))
})
export type SkillMapEdited = typeof SkillMapEdited.Type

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

/** A course's map as the learner sees it now: its version and its skills, in teaching order. */
export const currentSkillMap = (
  state: LearnerProjection,
  courseId: CourseId
): Option.Option<{ readonly version: CourseVersion; readonly skills: Seeds }> =>
  Option.map(HashMap.get(state.courses, courseId), (course) => ({
    version: course.version,
    skills: courseSkills(state, course).map(({ name, prerequisites, skillId }) => ({
      id: skillId,
      name,
      prerequisites
    }))
  }))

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

interface Applied {
  readonly skills: Seeds
  readonly carried: SkillMapEdited["carried"]
}

const unchanged = (skills: Seeds): Applied => ({ skills, carried: [] })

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

const apply = (skills: Seeds, edit: SkillMapEdit, limits: SkillMapLimits) =>
  Result.gen(function* () {
    switch (edit._tag) {
      case "AddSkill": {
        const name = yield* checkName("name", edit.name)
        const at = edit.after === null ? skills.length : (yield* findIndex(skills, edit.after)) + 1
        const added = { id: edit.skillId, name, prerequisites: edit.prerequisites }
        return unchanged([...skills.slice(0, at), added, ...skills.slice(at)])
      }
      case "RenameSkill": {
        const name = yield* checkName("name", edit.name)
        const at = yield* findIndex(skills, edit.skillId)
        return unchanged(skills.map((s, i) => (i === at ? { ...s, name } : s)))
      }
      case "UpdatePrerequisites": {
        const at = yield* findIndex(skills, edit.skillId)
        return unchanged(teachable(skills.map((s, i) => (i === at ? { ...s, prerequisites: edit.prerequisites } : s))))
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
        return {
          skills: teachable(split(skills, at, parts)),
          carried: [{ from: edit.skillId, to: parts.map((p) => p.id) }]
        }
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
        return unchanged(edit.order.flatMap((id) => Option.toArray(Option.fromUndefinedOr(byId.get(id)))))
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

const sameMap = (a: Seeds, b: Seeds) =>
  a.length === b.length &&
  a.every((s, i) => {
    const t = b[i]
    return (
      t !== undefined && s.id === t.id && s.name === t.name && s.prerequisites.join("\n") === t.prerequisites.join("\n")
    )
  })

/**
 * Edits the learner's copy of a course's map, against the version they last saw. The map that results must still be
 * valid, in an order that teaches every prerequisite first, and within the limits. An edit that changes nothing
 * appends nothing.
 */
export const decideEditSkillMap = (
  state: LearnerProjection,
  command: EditSkillMap,
  limits: SkillMapLimits = defaultSkillMapLimits
): Result.Result<ReadonlyArray<SkillMapEdited>, EditSkillMapError> =>
  Result.gen(function* () {
    const { courseId, edit, expectedVersion } = command
    const current = yield* Result.fromOption(currentSkillMap(state, courseId), () => new UnknownCourse({ courseId }))
    if (current.version !== expectedVersion) {
      return yield* Result.fail(new VersionConflict({ courseId, currentVersion: current.version }))
    }
    const { carried, skills } = yield* apply(current.skills, edit, limits)
    const invalid = validateSkillMap(skills)
    const problems = invalid.length > 0 ? invalid : orderProblems(skills)
    if (problems.length > 0) return yield* Result.fail(new InvalidSkillMap({ problems }))
    const exceeded = quota(skills, limits)
    if (exceeded !== undefined) return yield* Result.fail(exceeded)
    if (sameMap(current.skills, skills)) return []
    const before = new Set(current.skills.map((s) => s.id))
    const after = new Set(skills.map((s) => s.id))
    return [
      {
        _tag: "SkillMapEdited",
        courseId,
        from: current.version,
        version: CourseVersion.make(current.version + 1),
        skills,
        added: skills.filter((s) => !before.has(s.id)).map((s) => s.id),
        removed: current.skills.filter((s) => !after.has(s.id)).map((s) => s.id),
        carried
      }
    ]
  })
