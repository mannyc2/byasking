import { describe, expect } from "@effect/vitest"
import { Effect, Ref } from "effect"
import { JobId, Level, TokenId } from "@tutor/domain"
import { CreateCourse, type Principal, StartJobRequest } from "@tutor/core"
import { EventJournal } from "../src/index.ts"
import {
  ALGEBRA,
  check,
  client,
  endSession,
  enroll,
  EQS,
  fakeSocket,
  key,
  LEARNER,
  openSession,
  principal,
  query,
  receivedBy,
  Recorded,
  TestLearner,
  VARS
} from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const newCourse = CreateCourse.make({
  eventId: key(1),
  courseId: ALGEBRA,
  title: "Algebra",
  skills: [
    { id: VARS, name: "Variables", prerequisites: [] },
    { id: EQS, name: "Equations", prerequisites: [VARS] }
  ]
})

const importOf = (n: number, externalSessionId = "conv-1") =>
  client.startImportJob({
    principal,
    request: StartJobRequest.cases.ImportSession.make({ eventId: key(n), courseId: ALGEBRA, externalSessionId })
  })

const test = testOver(TestLearner)

/** A skill as the learner's pages read it. */
const vars = Effect.map(client.getCourse({ principal, input: { courseId: ALGEBRA } }), ({ skills }) =>
  skills.find(({ skillId }) => skillId === VARS)
)

describe("the store's writes, through the object", () => {
  test("append their events under their key, with who made them", function* () {
    yield* client.createCourse({ principal, input: newCourse })
    expect(yield* EventJournal.use((journal) => journal.readAll)).toMatchObject([
      { seq: 1, eventId: key(1), actor: { tokenId: "tok_a", agent: "claude_code" }, event: { _tag: "Enrolled" } }
    ])
  })

  test("answer a retry with the first answer, and refuse the key for anything else", function* () {
    const created = yield* client.createCourse({ principal, input: newCourse })
    expect(created).toMatchObject({ courseId: ALGEBRA, nextSkill: { skillId: VARS } })
    expect(yield* client.createCourse({ principal, input: newCourse })).toEqual(created)
    expect(yield* query("SELECT count(*) AS n FROM events")).toEqual([{ n: 1 }])
    const reused = client.createCourse({ principal, input: { ...newCourse, title: "Geometry" } })
    expect(yield* Effect.flip(reused)).toMatchObject({
      _tag: "WriteRefused",
      reason: { _tag: "IdempotencyConflict" }
    })
    expect((yield* client.listCourses({ principal })).courses).toHaveLength(1)
  })

  test("note a check's misconceptions, and drop the ones a later check resolves", function* () {
    yield* enroll(1)
    const session = yield* openSession(2)
    yield* check(3, session, { outcome: "wrong", misconceptions: ["sign_error", "drops_terms"] })
    expect(yield* vars).toMatchObject({ misconceptions: ["sign_error", "drops_terms"] })
    yield* check(4, session, { resolvedMisconceptions: ["sign_error"] })
    expect(yield* vars).toMatchObject({ misconceptions: ["drops_terms"] })
  })

  test("void a check once: it stops counting, and voiding it again appends nothing", function* () {
    yield* enroll(1)
    yield* check(3, yield* openSession(2), { misconceptions: ["sign_error"] })
    const undo = (n: number) => client.voidCheck({ principal, input: { eventId: key(n), checkId: key(3) } })
    expect(yield* undo(4)).toMatchObject({ dueAt: null, misconceptions: [] })
    yield* undo(5)
    expect(yield* query("SELECT count(*) AS n FROM events WHERE type = 'CheckVoided'")).toEqual([{ n: 1 }])
  })

  test("are refused for what the learner's data doesn't allow, with the domain's errors", function* () {
    expect(yield* Effect.flip(openSession(1))).toMatchObject({ _tag: "UnknownCourse", courseId: ALGEBRA })
    yield* enroll(2)
    expect(yield* Effect.flip(enroll(3))).toMatchObject({ _tag: "CoursePinned" })
    const sessionId = yield* openSession(4)
    const stale = client.requestLevelChange({
      principal,
      input: { eventId: key(5), sessionId, skillId: VARS, expectedLevel: Level.make(2), to: Level.make(3) }
    })
    expect(yield* Effect.flip(stale)).toMatchObject({ _tag: "StaleLevel", current: 0 })
    yield* endSession(6, sessionId, { focusNext: EQS, nextStep: "Try two-step equations" })
    expect(yield* Effect.flip(check(7, sessionId))).toMatchObject({ _tag: "SessionClosed" })
  })

  test("delete a course, and a retry of the delete is still a success", function* () {
    yield* client.createCourse({ principal, input: newCourse })
    const remove = client.deleteCourse({ principal, input: { eventId: key(2), courseId: ALGEBRA } })
    yield* remove
    expect(yield* client.listCourses({ principal })).toMatchObject({ courses: [] })
    yield* remove
    const again = client.deleteCourse({ principal, input: { eventId: key(3), courseId: ALGEBRA } })
    expect(yield* Effect.flip(again)).toMatchObject({ _tag: "UnknownCourse" })
  })

  test("tell one agent that another is teaching", function* () {
    yield* client.createCourse({ principal, input: newCourse })
    yield* openSession(2)
    const other: Principal = { ...principal, tokenId: TokenId.make("tok_b"), agent: "cursor" }
    expect(yield* client.getCourse({ principal: other, input: { courseId: ALGEBRA } })).toMatchObject({
      activeAgent: "claude_code"
    })
    const started = client.startSession({ principal: other, input: { eventId: key(3), courseId: ALGEBRA } })
    expect(yield* started).toMatchObject({ otherAgent: "claude_code" })
  })
})

describe("an import job", () => {
  test("starts once per eventId", function* () {
    yield* enroll(1)
    const page = fakeSocket({ learnerId: LEARNER, tokenId: "tok_a", courseId: null })
    yield* Recorded.use((r) => Ref.set(r.sockets, [page]))
    const job = yield* importOf(2)
    expect(job).toMatchObject({ kind: "ImportSession", status: "working" })
    expect(yield* importOf(2)).toEqual(job)
    // The retry moved nothing, so the open pages hear of the job once.
    expect(receivedBy(page)).toEqual([{ _tag: "JobChanged", jobId: job.jobId, status: "working" }])
    expect(yield* client.listJobs({ limit: 10 })).toHaveLength(1)
    expect(yield* Effect.flip(importOf(2, "conv-2"))).toMatchObject({ _tag: "WriteRefused" })
    expect(yield* Effect.flip(importOf(1))).toMatchObject({ _tag: "WriteRefused" })
  })

  test("needs a course the learner has", function* () {
    expect(yield* Effect.flip(importOf(1))).toMatchObject({ _tag: "UnknownCourse", courseId: ALGEBRA })
    expect(yield* client.listJobs({ limit: 10 })).toEqual([])
  })

  test("takes input only while it's waiting for some", function* () {
    yield* enroll(1)
    const { jobId } = yield* importOf(2)
    const answer = client.submitJobInput({ jobId, input: { courseId: "algebra" } })
    expect(yield* Effect.flip(answer)).toMatchObject({ _tag: "InvalidJobState", status: "working" })
    yield* client.updateJob({ jobId, status: "input_required", statusMessage: "Which course?" })
    expect(yield* answer).toMatchObject({ status: "working", result: { courseId: "algebra" } })
    const unknown = client.submitJobInput({ jobId: JobId.make("job_nope"), input: null })
    expect(yield* Effect.flip(unknown)).toMatchObject({ _tag: "UnknownJob" })
  })
})
