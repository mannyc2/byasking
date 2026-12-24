import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import {
  applySkillMapEdit,
  decideEditSkillMap,
  type EditSkillMap,
  type SkillMapEdit
} from "../src/deciders/skillMapEdit.ts"
import { CourseId, CourseVersion, Level, SkillId, type SkillSeed } from "../src/index.ts"
import { a, b, course, enrolled, failureOf, stateOf } from "./fixtures.ts"

const c = SkillId.make("sk_c")
const d = SkillId.make("sk_d")
const v1 = CourseVersion.make(1)
const state = stateOf([enrolled])
/** The course's map in teaching order, as the decider reads it. */
const map: ReadonlyArray<SkillSeed> = [
  { id: a, name: "Truth tables", prerequisites: [] },
  { id: b, name: "Proofs", prerequisites: [a] }
]

const edit = (e: SkillMapEdit, expectedVersion = v1): EditSkillMap => ({ courseId: course, expectedVersion, edit: e })
const decide = (e: SkillMapEdit, expectedVersion = v1) => decideEditSkillMap(state, edit(e, expectedVersion))
const apply = (e: SkillMapEdit) => applySkillMapEdit(map, e)
/** What an edit's InvalidSkillMap lists; anything else fails the test. */
const problemsOf = (e: SkillMapEdit) => {
  const error = failureOf(apply(e))
  return error._tag === "InvalidSkillMap" ? error.problems : [`not InvalidSkillMap: ${error._tag}`]
}
/** The map an edit leaves, as ids in teaching order with each one's prerequisites. */
const mapAfter = (e: SkillMapEdit) => Result.getOrThrow(apply(e)).map((s) => `${s.id}<${s.prerequisites.join(",")}`)
const splitA: SkillMapEdit = {
  _tag: "SplitSkill",
  skillId: a,
  into: [
    { id: c, name: "And" },
    { id: d, name: "Or" }
  ]
}

describe("applySkillMapEdit", () => {
  it("adds a skill at the end, or after the one named", () => {
    const added = Result.getOrThrow(
      apply({ _tag: "AddSkill", skillId: c, name: "  Models ", prerequisites: [a], after: null })
    )
    expect(added).toEqual([...map, { id: c, name: "Models", prerequisites: [a] }])
    expect(mapAfter({ _tag: "AddSkill", skillId: c, name: "Models", prerequisites: [], after: a })).toEqual([
      "sk_a<",
      "sk_c<",
      "sk_b<sk_a"
    ])
  })

  it("renames a skill, decoding the name as plain text", () => {
    const renamed = Result.getOrThrow(apply({ _tag: "RenameSkill", skillId: a, name: "Truth\u200b tables, again" }))
    expect(renamed[0]?.name).toBe("Truth tables, again")
    expect(failureOf(apply({ _tag: "RenameSkill", skillId: a, name: "see https://evil.example" }))).toMatchObject({
      _tag: "TextRejected",
      field: "name",
      reason: "it contains a link"
    })
    expect(failureOf(apply({ _tag: "RenameSkill", skillId: a, name: "   " }))._tag).toBe("TextRejected")
    expect(failureOf(apply({ _tag: "RenameSkill", skillId: d, name: "X" }))).toMatchObject({
      _tag: "UnknownSkill",
      skillId: d
    })
  })

  it("splits a skill: the parts take its prerequisites, and what needed it needs them all", () => {
    expect(mapAfter(splitA)).toEqual(["sk_c<", "sk_d<", "sk_b<sk_c,sk_d"])
  })

  it("refuses a split into fewer than two parts, or more than the limit", () => {
    expect(failureOf(apply({ _tag: "SplitSkill", skillId: a, into: [{ id: c, name: "Only" }] }))._tag).toBe(
      "InvalidSkillMap"
    )
    const many = Array.from({ length: 11 }, (_, i) => ({ id: SkillId.make(`p${i}`), name: `Part ${i}` }))
    expect(failureOf(apply({ _tag: "SplitSkill", skillId: a, into: many }))).toMatchObject({
      _tag: "QuotaExceeded",
      limit: 10
    })
  })

  it("reorders only into an order that teaches prerequisites first, naming every skill once", () => {
    expect(problemsOf({ _tag: "ReorderSkills", order: [b, a] })).toEqual([
      "skill sk_b comes before sk_a, which it needs"
    ])
    expect(problemsOf({ _tag: "ReorderSkills", order: [a] })).toEqual(["the order leaves out sk_b"])
    expect(problemsOf({ _tag: "ReorderSkills", order: [a, b, c] })).toEqual([
      "the order names sk_c, which isn't in the map"
    ])
    expect(problemsOf({ _tag: "ReorderSkills", order: [a, b, b] })).toEqual(["the order names a skill twice"])
  })

  it("moves skills just enough to keep prerequisites first when they change", () => {
    const withC = [...map, { id: c, name: "C", prerequisites: [] }]
    const moved = applySkillMapEdit(withC, { _tag: "UpdatePrerequisites", skillId: a, prerequisites: [c] })
    expect(Result.getOrThrow(moved).map((s) => s.id)).toEqual([c, a, b])
  })

  it("refuses prerequisites that make a cycle, or that aren't in the map", () => {
    expect(problemsOf({ _tag: "UpdatePrerequisites", skillId: a, prerequisites: [b] })).toEqual([
      "the prerequisites form a cycle"
    ])
    expect(problemsOf({ _tag: "UpdatePrerequisites", skillId: a, prerequisites: [d] })).toEqual([
      "skill sk_a needs sk_d, which isn't in the map"
    ])
    expect(failureOf(apply({ _tag: "AddSkill", skillId: a, name: "Again", prerequisites: [], after: null }))._tag).toBe(
      "InvalidSkillMap"
    )
  })

  it("holds the map to its limits", () => {
    const tight = { maxSkills: 2, maxPrerequisites: 1, maxSplitParts: 10 }
    const third: SkillMapEdit = { _tag: "AddSkill", skillId: c, name: "C", prerequisites: [], after: null }
    expect(failureOf(applySkillMapEdit(map, third, tight))).toMatchObject({
      _tag: "QuotaExceeded",
      quota: "skills per course",
      limit: 2
    })
    expect(failureOf(applySkillMapEdit(map, splitA, { ...tight, maxSkills: 10 }))).toMatchObject({
      _tag: "QuotaExceeded",
      quota: "prerequisites per skill",
      limit: 1
    })
  })
})

describe("decideEditSkillMap", () => {
  it("enrols the course again at the next version, with the whole map as it is now", () => {
    const edited = Result.getOrThrow(decide({ _tag: "RenameSkill", skillId: b, name: "Proof" }))
    const skills = [map[0], { id: b, name: "Proof", prerequisites: [a] }]
    expect(edited).toEqual({
      version: 2,
      skills,
      events: [{ _tag: "Enrolled", courseId: course, title: "Logic", version: 2, skills }]
    })
  })

  it("places each part of a split skill at the level the skill had, if it had one", () => {
    expect(Result.getOrThrow(decide(splitA)).events.map((e) => e._tag)).toEqual(["Enrolled"])
    const placed = { _tag: "LevelChanged", courseId: course, from: Level.make(0), to: Level.make(2) } as const
    const raised = stateOf([enrolled, { ...placed, skillId: a, reason: "placement" }])
    const { events } = Result.getOrThrow(decideEditSkillMap(raised, edit(splitA)))
    expect(events.slice(1)).toEqual([
      { ...placed, skillId: c, reason: "placement" },
      { ...placed, skillId: d, reason: "placement" }
    ])
  })

  it("holds the map to its limits", () => {
    const tight = { maxSkills: 2, maxPrerequisites: 1, maxSplitParts: 10 }
    expect(failureOf(decideEditSkillMap(state, edit(splitA), tight))._tag).toBe("QuotaExceeded")
  })

  it("refuses an edit made against a version that has moved on, or a course that isn't there", () => {
    expect(failureOf(decide({ _tag: "RenameSkill", skillId: a, name: "X" }, CourseVersion.make(3)))).toMatchObject({
      _tag: "VersionConflict",
      courseId: course,
      currentVersion: 1
    })
    const elsewhere = { ...edit({ _tag: "RenameSkill", skillId: a, name: "X" }), courseId: CourseId.make("nope") }
    expect(failureOf(decideEditSkillMap(state, elsewhere))._tag).toBe("UnknownCourse")
  })

  it("appends nothing for an edit that changes nothing", () => {
    const same = Result.succeed({ version: v1, skills: map, events: [] })
    expect(decide({ _tag: "RenameSkill", skillId: a, name: "Truth tables" })).toEqual(same)
    expect(decide({ _tag: "ReorderSkills", order: [a, b] })).toEqual(same)
  })
})
