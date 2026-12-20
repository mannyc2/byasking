import { describe, expect, it } from "@effect/vitest"
import { Option, Result, Schema } from "effect"
import {
  currentSkillMap,
  decideEditSkillMap,
  type EditSkillMap,
  type SkillMapEdit,
  SkillMapEdited
} from "../src/deciders/skillMapEdit.ts"
import { CourseId, CourseVersion, SkillId } from "../src/index.ts"
import { a, b, course, enrolled, failureOf, seeds, stateOf } from "./fixtures.ts"

const c = SkillId.make("sk_c")
const d = SkillId.make("sk_d")
const v1 = CourseVersion.make(1)
const state = stateOf([enrolled])

const edit = (e: SkillMapEdit, expectedVersion = v1): EditSkillMap => ({ courseId: course, expectedVersion, edit: e })
const decide = (e: SkillMapEdit, expectedVersion = v1) => decideEditSkillMap(state, edit(e, expectedVersion))
/** What an edit's InvalidSkillMap lists; anything else fails the test. */
const problemsOf = (e: SkillMapEdit) => {
  const error = failureOf(decide(e))
  return error._tag === "InvalidSkillMap" ? error.problems : [`not InvalidSkillMap: ${error._tag}`]
}
/** The map an edit leaves, as ids in teaching order with each one's prerequisites. */
const mapAfter = (e: SkillMapEdit) =>
  Result.getOrThrow(decide(e))[0]?.skills.map((s) => `${s.id}<${s.prerequisites.join(",")}`)

describe("decideEditSkillMap", () => {
  it("reads the course's map in teaching order", () => {
    expect(currentSkillMap(state, course)).toEqual(
      Option.some({
        version: 1,
        skills: [
          { id: a, name: "Truth tables", prerequisites: [] },
          { id: b, name: "Proofs", prerequisites: [a] }
        ]
      })
    )
  })

  it("adds a skill at the end, or after the one named, and moves to the next version", () => {
    const [edited] = Result.getOrThrow(
      decide({ _tag: "AddSkill", skillId: c, name: "  Models ", prerequisites: [a], after: null })
    )
    expect(edited).toMatchObject({
      _tag: "SkillMapEdited",
      courseId: course,
      from: 1,
      version: 2,
      added: [c],
      removed: []
    })
    expect(edited?.skills.at(-1)).toEqual({ id: c, name: "Models", prerequisites: [a] })
    expect(mapAfter({ _tag: "AddSkill", skillId: c, name: "Models", prerequisites: [], after: a })).toEqual([
      "sk_a<",
      "sk_c<",
      "sk_b<sk_a"
    ])
  })

  it("renames a skill, decoding the name as plain text", () => {
    const [edited] = Result.getOrThrow(decide({ _tag: "RenameSkill", skillId: a, name: "Truth\u200b tables, again" }))
    expect(edited?.skills[0]?.name).toBe("Truth tables, again")
    expect(failureOf(decide({ _tag: "RenameSkill", skillId: a, name: "see https://evil.example" }))).toMatchObject({
      _tag: "TextRejected",
      field: "name",
      reason: "it contains a link"
    })
    expect(failureOf(decide({ _tag: "RenameSkill", skillId: a, name: "   " }))._tag).toBe("TextRejected")
  })

  it("splits a skill: the parts take its prerequisites, and what needed it needs them all", () => {
    const [edited] = Result.getOrThrow(
      decide({
        _tag: "SplitSkill",
        skillId: a,
        into: [
          { id: c, name: "And" },
          { id: d, name: "Or" }
        ]
      })
    )
    expect(edited?.skills.map((s) => `${s.id}<${s.prerequisites.join(",")}`)).toEqual([
      "sk_c<",
      "sk_d<",
      "sk_b<sk_c,sk_d"
    ])
    expect(edited).toMatchObject({ added: [c, d], removed: [a], carried: [{ from: a, to: [c, d] }] })
  })

  it("refuses a split into fewer than two parts, or more than the limit", () => {
    expect(failureOf(decide({ _tag: "SplitSkill", skillId: a, into: [{ id: c, name: "Only" }] }))._tag).toBe(
      "InvalidSkillMap"
    )
    const many = Array.from({ length: 11 }, (_, i) => ({ id: SkillId.make(`p${i}`), name: `Part ${i}` }))
    expect(failureOf(decide({ _tag: "SplitSkill", skillId: a, into: many }))).toMatchObject({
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
    const withC = stateOf([
      {
        _tag: "Enrolled",
        courseId: course,
        title: "Logic",
        version: v1,
        skills: [...seeds, { id: c, name: "C", prerequisites: [] }]
      }
    ])
    const [edited] = Result.getOrThrow(
      decideEditSkillMap(withC, edit({ _tag: "UpdatePrerequisites", skillId: a, prerequisites: [c] }))
    )
    expect(edited?.skills.map((s) => s.id)).toEqual([c, a, b])
  })

  it("refuses prerequisites that make a cycle, or that aren't in the map", () => {
    expect(problemsOf({ _tag: "UpdatePrerequisites", skillId: a, prerequisites: [b] })).toEqual([
      "the prerequisites form a cycle"
    ])
    expect(problemsOf({ _tag: "UpdatePrerequisites", skillId: a, prerequisites: [d] })).toEqual([
      "skill sk_a needs sk_d, which isn't in the map"
    ])
    expect(
      failureOf(decide({ _tag: "AddSkill", skillId: a, name: "Again", prerequisites: [], after: null }))._tag
    ).toBe("InvalidSkillMap")
  })

  it("holds the map to its limits", () => {
    const tight = { maxSkills: 2, maxPrerequisites: 1, maxSplitParts: 10 }
    expect(
      failureOf(
        decideEditSkillMap(
          state,
          edit({ _tag: "AddSkill", skillId: c, name: "C", prerequisites: [], after: null }),
          tight
        )
      )
    ).toMatchObject({ _tag: "QuotaExceeded", quota: "skills per course", limit: 2 })
    const wide = decideEditSkillMap(
      state,
      edit({
        _tag: "SplitSkill",
        skillId: a,
        into: [
          { id: c, name: "C" },
          { id: d, name: "D" }
        ]
      }),
      { ...tight, maxSkills: 10 }
    )
    expect(failureOf(wide)).toMatchObject({ _tag: "QuotaExceeded", quota: "prerequisites per skill", limit: 1 })
  })

  it("refuses an edit made against a version that has moved on, or a course or skill that isn't there", () => {
    expect(failureOf(decide({ _tag: "RenameSkill", skillId: a, name: "X" }, CourseVersion.make(3)))).toMatchObject({
      _tag: "VersionConflict",
      courseId: course,
      currentVersion: 1
    })
    const elsewhere = { ...edit({ _tag: "RenameSkill", skillId: a, name: "X" }), courseId: CourseId.make("nope") }
    expect(failureOf(decideEditSkillMap(state, elsewhere))._tag).toBe("UnknownCourse")
    expect(failureOf(decide({ _tag: "RenameSkill", skillId: d, name: "X" }))).toMatchObject({
      _tag: "UnknownSkill",
      skillId: d
    })
  })

  it("appends nothing for an edit that changes nothing", () => {
    expect(decide({ _tag: "RenameSkill", skillId: a, name: "Truth tables" })).toEqual(Result.succeed([]))
    expect(decide({ _tag: "ReorderSkills", order: [a, b] })).toEqual(Result.succeed([]))
  })

  it("gives a result that crosses the wire and back unchanged", () => {
    const [edited] = Result.getOrThrow(decide({ _tag: "RenameSkill", skillId: b, name: "Proof" }))
    const codec = Schema.toCodecJson(SkillMapEdited)
    const wire = JSON.parse(JSON.stringify(Schema.encodeSync(codec)(edited!)))
    expect(Schema.decodeUnknownSync(codec)(wire)).toEqual(edited)
  })
})
