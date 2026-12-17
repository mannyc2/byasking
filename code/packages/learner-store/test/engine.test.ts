import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Result, Schema } from "effect"
import {
  createCourse,
  endSession,
  getCourse,
  getDueReviews,
  getSkillHistory,
  listCourses,
  noteMisconception,
  Principal,
  recordCheck,
  requestLevelChange,
  startSession,
  type StoreContract
} from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine } from "../src/engine.ts"
import { nodeSql } from "./nodeSql.ts"

const principal = (tokenId = "tok_cc", agent: Principal["agent"] = "claude_code"): Principal =>
  Schema.decodeUnknownSync(Principal)({
    learnerId: "lrn_1",
    tokenId,
    client: "personal",
    agent,
    scopes: ["tutor:write"],
    timeZone: "America/New_York"
  })

const at = (iso: string) => DateTime.makeUnsafe(iso) as DateTime.Utc
const day0 = at("2026-12-16T15:00:00Z")

let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`

const engine = (db = new DatabaseSync(":memory:"), limits?: any) => {
  return new LearnerEngine(nodeSql(db), { schedule: ladderNext, newId: () => `sess${++n}`, limits })
}

const call = <C extends StoreContract>(e: LearnerEngine, c: C, input: unknown, now = day0, p = principal()) =>
  e.handle(p, c, Schema.decodeUnknownSync(c.input as any)(input) as any, now)

const ok = <A>(r: Result.Result<A, unknown>): A => {
  if (Result.isFailure(r)) throw new Error(`expected success, got ${JSON.stringify(r.failure)}`)
  return r.success
}
const err = (r: Result.Result<unknown, unknown>): any => {
  if (Result.isSuccess(r)) throw new Error("expected a failure")
  return r.failure
}

const logic = {
  courseId: "logic",
  title: "Propositional logic",
  skills: [
    { id: "connectives", name: "Connectives", prerequisites: [] },
    { id: "truth-tables", name: "Truth tables", prerequisites: ["connectives"] }
  ]
}

const setup = (e: LearnerEngine) => {
  ok(call(e, createCourse, { eventId: uuid(), ...logic }))
  return ok(call(e, startSession, { eventId: uuid(), courseId: "logic" })).sessionId
}

const check = (sessionId: string, extra: Record<string, unknown> = {}) => ({
  eventId: uuid(),
  sessionId,
  skillId: "connectives",
  kind: "practice",
  outcome: "correct",
  prompted: false,
  hintCount: 0,
  targetLevel: 1,
  question: "What does p and q mean when p is false?",
  answerSummary: "False, because both must hold.",
  ...extra
})

describe("LearnerEngine", () => {
  it("a course resumes in a fresh session two days later with its reviews due", () => {
    const db = new DatabaseSync(":memory:")
    const first = engine(db)
    const session = setup(first)
    const recorded = ok(call(first, recordCheck, check(session)))
    expect(recorded.dueAt).not.toBeNull()
    ok(call(first, endSession, { eventId: uuid(), sessionId: session, summary: "Covered connectives." }))

    // A new object instance on the same storage: the next chat, after hibernation.
    const later = engine(db)
    const twoDays = at("2026-12-18T15:00:00Z")
    const due = ok(call(later, getDueReviews, {}, twoDays))
    expect(due.dueNow.map((d) => d.skillId)).toEqual(["connectives"])
    const courses = ok(call(later, listCourses, {}, twoDays))
    expect(courses.courses[0]).toMatchObject({ courseId: "logic", due: 1, skills: 2 })
    const started = ok(call(later, startSession, { eventId: uuid(), courseId: "logic" }, twoDays))
    expect(started.dueReviews.map((d) => d.skillId)).toEqual(["connectives"])
  })

  it("the same eventId sent twice records one check", () => {
    const e = engine()
    const session = setup(e)
    const input = check(session)
    const a = ok(call(e, recordCheck, input))
    const b = ok(call(e, recordCheck, input))
    expect(b).toEqual(a)
    expect(e.events().filter((r) => r.event._tag === "CheckRecorded")).toHaveLength(1)
    expect(err(call(e, recordCheck, { ...input, outcome: "wrong" }))._tag).toBe("IdempotencyConflict")
  })

  it("refuses an unearned raise with what's missing, then allows it", () => {
    const e = engine()
    const session = setup(e)
    const refused = err(call(e, requestLevelChange, {
      eventId: uuid(), sessionId: session, skillId: "connectives", expectedLevel: 0, to: 1
    }))
    expect(refused._tag).toBe("LevelChangeNotEarned")
    expect(refused.missing).toContain("two correct checks")
    ok(call(e, recordCheck, check(session, { prompted: true })))
    const second = ok(call(e, recordCheck, check(session)))
    expect(second.raiseEligible).toBe(true)
    const raised = ok(call(e, requestLevelChange, {
      eventId: uuid(), sessionId: session, skillId: "connectives", expectedLevel: 0, to: 1
    }))
    expect(raised.level).toBe(1)
    const stale = err(call(e, requestLevelChange, {
      eventId: uuid(), sessionId: session, skillId: "connectives", expectedLevel: 0, to: 0
    }))
    expect(stale).toMatchObject({ _tag: "StaleLevel", current: 1 })
  })

  it("next skill follows prerequisites and placement", () => {
    const e = engine()
    const created = ok(call(e, createCourse, {
      eventId: uuid(),
      ...logic,
      skills: [{ ...logic.skills[0], placement: 3 }, logic.skills[1]]
    }))
    expect(created.nextSkill?.skillId).toBe("truth-tables")
    const course = ok(call(e, getCourse, { courseId: "logic" }))
    expect(course.skills.map((s) => [s.skillId, s.level])).toEqual([["connectives", 3], ["truth-tables", 0]])
  })

  it("refuses a cyclic skill map and an existing course", () => {
    const e = engine()
    const cyclic = err(call(e, createCourse, {
      eventId: uuid(),
      courseId: "loop",
      title: "Loop",
      skills: [{ id: "a", name: "A", prerequisites: ["b"] }, { id: "b", name: "B", prerequisites: ["a"] }]
    }))
    expect(cyclic._tag).toBe("InvalidSkillMap")
    setup(e)
    expect(err(call(e, createCourse, { eventId: uuid(), ...logic }))._tag).toBe("CoursePinned")
  })

  it("refuses links in stored text and appends nothing", () => {
    const e = engine()
    const session = setup(e)
    const before = e.events().length
    const refused = err(call(e, recordCheck, check(session, { answerSummary: "see https://example.com" })))
    expect(refused).toMatchObject({ _tag: "TextRejected", field: "answerSummary" })
    expect(e.events()).toHaveLength(before)
    // The refused eventId wasn't used, so it can be sent again with fixed text.
  })

  it("limits writes per token and says when to retry", () => {
    const e = engine(new DatabaseSync(":memory:"), {
      writesPerToken: { count: 2, periodMs: 60_000, burst: 2 },
      writesPerLearner: { count: 1000, periodMs: 3_600_000, burst: 1000 },
      maxEnrolments: 10, maxSkills: 100, maxEvents: 1000
    })
    const session = setup(e) // two writes
    const limited = err(call(e, recordCheck, check(session)))
    expect(limited._tag).toBe("RateLimited")
    expect(limited.retryInSeconds).toBeGreaterThan(0)
    ok(call(e, recordCheck, check(session), at("2026-12-16T15:01:00Z")))
  })

  it("closes a session at end_session, notes misconceptions once, keeps history", () => {
    const e = engine()
    const session = setup(e)
    ok(call(e, recordCheck, check(session, { outcome: "wrong" })))
    const noted = { sessionId: session, skillId: "connectives", code: "or_is_exclusive", text: "Reads or as exclusive." }
    ok(call(e, noteMisconception, { eventId: uuid(), ...noted }))
    const twice = ok(call(e, noteMisconception, { eventId: uuid(), ...noted }))
    expect(twice.misconceptions).toEqual(["or_is_exclusive"])
    const history = ok(call(e, getSkillHistory, { courseId: "logic", skillId: "connectives" }))
    expect(history.checks[0]).toMatchObject({ outcome: "wrong", answer: "False, because both must hold." })
    ok(call(e, endSession, { eventId: uuid(), sessionId: session, summary: "Done." }))
    expect(err(call(e, recordCheck, check(session)))._tag).toBe("SessionClosed")
  })

  it("tells a second agent who else is tutoring the course", () => {
    const e = engine()
    setup(e)
    const other = ok(call(e, startSession, { eventId: uuid(), courseId: "logic" }, day0, principal("tok_web", "claude_ai")))
    expect(other.otherAgent).toBe("Claude Code is tutoring this course right now.")
  })
})
