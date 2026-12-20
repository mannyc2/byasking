import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Result, Schema, Struct } from "effect"
import {
  checkHistory,
  decideCheck,
  decideEndSession,
  decideEnroll,
  decideLevelChange,
  decideStartSession,
  decideVoidCheck,
  emptyProjection,
  findSkill,
  Level,
  project,
  type RecordCheck,
  SessionHandle,
  SkillId,
  TutorEvent
} from "../src/index.ts"
import {
  a,
  b,
  check,
  course,
  enrolled,
  failureOf,
  level,
  log,
  rules,
  seeds,
  session,
  started,
  stateOf,
  uuid
} from "./fixtures.ts"

const ready = stateOf([enrolled, started])
const { _tag: _, courseId: __, ...recordCheck } = check()
const command = (over: Partial<RecordCheck> = {}): RecordCheck => ({ ...recordCheck, ...over })
const CheckInput = Arbitrary.map(Arbitrary.schema(TutorEvent.cases.CheckRecorded), (event): RecordCheck => ({
  ...Struct.omit(event, ["_tag", "courseId"]),
  session,
  timeZone: null
}))

describe("decideEnroll", () => {
  const enroll = { courseId: course, title: "Logic", skills: seeds }
  it("enrols at version 1 and places the skills a diagnostic placed", () => {
    const placed = seeds.map((s) => (s.id === a ? { ...s, placement: level(2) } : { ...s, placement: level(0) }))
    expect(decideEnroll(emptyProjection, { ...enroll, skills: placed })).toEqual(
      Result.succeed([
        enrolled,
        { _tag: "LevelChanged", courseId: course, skillId: a, from: 0, to: 2, reason: "placement" }
      ])
    )
  })
  it("refuses a course that exists, and a map with problems", () => {
    expect(failureOf(decideEnroll(ready, enroll))).toMatchObject({ _tag: "CoursePinned", pinned: 1 })
    const broken = [{ id: a, name: "A", prerequisites: [SkillId.make("missing")] }]
    expect(failureOf(decideEnroll(emptyProjection, { ...enroll, skills: broken }))._tag).toBe("InvalidSkillMap")
  })
})

describe("sessions", () => {
  it("starts only in a course the learner has", () => {
    expect(decideStartSession(ready, { session, courseId: course })).toEqual(Result.succeed([started]))
    expect(failureOf(decideStartSession(emptyProjection, { session, courseId: course }))._tag).toBe("UnknownCourse")
  })
  it("ends once, with a focus from its own course", () => {
    const end = { session, focusNext: b, nextStep: "Open with a proof by cases" }
    const ended = Result.getOrThrow(decideEndSession(ready, end))
    expect(ended).toEqual([{ _tag: "SessionEnded", courseId: course, ...end }])
    expect(failureOf(decideEndSession(stateOf([enrolled, started, ...ended]), end))._tag).toBe("SessionClosed")
    expect(failureOf(decideEndSession(ready, { ...end, focusNext: SkillId.make("elsewhere") }))._tag).toBe(
      "UnknownSkill"
    )
  })
})

describe("decideCheck", () => {
  it.prop("writes one check, under the session's own course", [CheckInput], ([input]) => {
    expect(decideCheck(ready, { ...input, skillId: a })).toEqual(
      Result.succeed([{ ...input, _tag: "CheckRecorded", skillId: a, courseId: course }])
    )
  })
  it("refuses a closed session, an unknown skill and a made-up time zone", () => {
    const closed = command({ session: SessionHandle.make("s_gone") })
    expect(failureOf(decideCheck(ready, closed))._tag).toBe("SessionClosed")
    expect(failureOf(decideCheck(ready, command({ skillId: SkillId.make("nope") })))._tag).toBe("UnknownSkill")
    expect(failureOf(decideCheck(ready, command({ timeZone: "Mars/Olympus" })))).toMatchObject({ field: "timeZone" })
    expect(Result.isSuccess(decideCheck(ready, command({ timeZone: "Europe/Paris" })))).toBe(true)
  })
})

describe("decideLevelChange", () => {
  const change = { session, skillId: a, expectedLevel: level(0), to: level(1), today: "2026-12-01" }
  const earned = stateOf([enrolled, started, check(), check({ checkId: uuid(901) })])

  it("moves up one earned level at a time", () => {
    expect(failureOf(decideLevelChange(ready, change))).toMatchObject({ _tag: "LevelChangeNotEarned" })
    expect(decideLevelChange(earned, change)).toEqual(
      Result.succeed([{ _tag: "LevelChanged", courseId: course, skillId: a, from: 0, to: 1, reason: "requested" }])
    )
    expect(failureOf(decideLevelChange(earned, { ...change, to: level(3) }))).toMatchObject({
      _tag: "LevelChangeNotEarned",
      missing: ["ask for level 1"],
      blocked: "skips_a_level"
    })
  })
  it("says how to go on, whatever holds a raise back", () => {
    const notYet = failureOf(decideLevelChange(ready, change))
    expect(notYet).toMatchObject({ blocked: "checks_missing" })
    expect(notYet.message).toContain("Fix: record those checks with record_check")
    const skipped = failureOf(decideLevelChange(earned, { ...change, to: level(3) }))
    expect(skipped.message).toContain("Fix: ask for level 1 first")
    expect(skipped.message).not.toContain("record_check")
    const noRaises = { readyLevel: level(0), raises: [] }
    const top = failureOf(decideLevelChange(earned, change, noRaises))
    expect(top).toMatchObject({ blocked: "at_top", missing: ["level 0 is the top"] })
    expect(top.message).toContain("Fix: leave the level as it is")
    expect(top.message).not.toContain("record_check")
  })
  it("refuses a level the caller read too long ago", () => {
    expect(failureOf(decideLevelChange(ready, { ...change, expectedLevel: level(2) }))).toMatchObject({
      _tag: "StaleLevel",
      current: 0
    })
  })
  it.prop("always allows a move down, and changes nothing for no move", [Level, Level], ([at, to]) => {
    const placed = stateOf([
      enrolled,
      started,
      { _tag: "LevelChanged", courseId: course, skillId: a, from: level(0), to: at, reason: "placement" }
    ])
    const events = decideLevelChange(placed, { ...change, expectedLevel: at, to })
    return to > at ? Result.isFailure(events) : Result.getOrThrow(events).length === (to === at ? 0 : 1)
  })
})

describe("decideVoidCheck", () => {
  const records = log([enrolled, started, check()])
  it("takes the check out of the evidence, once", () => {
    const voided = Result.getOrThrow(decideVoidCheck(checkHistory(records, uuid(900)), { checkId: uuid(900) }))
    const after = log([enrolled, started, check(), ...voided])
    expect(Option.getOrThrow(findSkill(project(after, rules), course, a)).evidence).toEqual([])
    expect(decideVoidCheck(checkHistory(after, uuid(900)), { checkId: uuid(900) })).toEqual(Result.succeed([]))
  })
  it("refuses a check it has never seen", () => {
    expect(failureOf(decideVoidCheck(checkHistory(records, uuid(1)), { checkId: uuid(1) }))._tag).toBe("UnknownCheck")
  })
})

describe("every decider", () => {
  it.prop("gives events that survive storage as JSON", [CheckInput], ([input]) => {
    const codec = Schema.toCodecJson(Schema.Array(TutorEvent))
    const events = Result.getOrThrow(decideCheck(ready, { ...input, skillId: b }))
    expect(Schema.decodeSync(codec)(Schema.encodeSync(codec)(events))).toEqual(events)
  })
})
