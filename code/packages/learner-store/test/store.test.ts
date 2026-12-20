import { describe, expect, it } from "@effect/vitest"
import { Effect, Ref } from "effect"
import { JobId, TokenId } from "@tutor/domain"
import { CreateCourse, type Principal, StartJobRequest } from "@tutor/core"
import {
  ALGEBRA,
  client,
  enroll,
  EQS,
  execute,
  fakeSocket,
  key,
  LEARNER,
  principal,
  receivedBy,
  Recorded,
  TestLearner,
  VARS
} from "./support.ts"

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

describe("the store's writes, through the object", () => {
  it.effect("answer a retry with the first answer, and refuse the key for anything else", () =>
    Effect.gen(function* () {
      const created = yield* client.createCourse({ principal, input: newCourse })
      expect(created).toMatchObject({ courseId: ALGEBRA, nextSkill: { skillId: VARS } })
      expect(yield* client.createCourse({ principal, input: newCourse })).toEqual(created)
      const reused = client.createCourse({ principal, input: { ...newCourse, title: "Geometry" } })
      expect(yield* Effect.flip(reused)).toMatchObject({
        _tag: "WriteRefused",
        reason: { _tag: "IdempotencyConflict" }
      })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("delete a course, and a retry of the delete is still a success", () =>
    Effect.gen(function* () {
      yield* client.createCourse({ principal, input: newCourse })
      const remove = client.deleteCourse({ principal, input: { eventId: key(2), courseId: ALGEBRA } })
      yield* remove
      expect(yield* client.listCourses({ principal })).toMatchObject({ courses: [] })
      yield* remove
      const again = client.deleteCourse({ principal, input: { eventId: key(3), courseId: ALGEBRA } })
      expect(yield* Effect.flip(again)).toMatchObject({ _tag: "UnknownCourse" })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("tell one agent that another is teaching", () =>
    Effect.gen(function* () {
      yield* client.createCourse({ principal, input: newCourse })
      yield* client.startSession({ principal, input: { eventId: key(2), courseId: ALGEBRA } })
      const other: Principal = { ...principal, tokenId: TokenId.make("tok_b"), agent: "cursor" }
      expect(yield* client.getCourse({ principal: other, input: { courseId: ALGEBRA } })).toMatchObject({
        activeAgent: "claude_code"
      })
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("an import job", () => {
  it.effect("starts once per eventId", () =>
    Effect.gen(function* () {
      yield* execute(1, enroll())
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
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("needs a course the learner has", () =>
    Effect.gen(function* () {
      expect(yield* Effect.flip(importOf(1))).toMatchObject({ _tag: "UnknownCourse", courseId: ALGEBRA })
      expect(yield* client.listJobs({ limit: 10 })).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("takes input only while it's waiting for some", () =>
    Effect.gen(function* () {
      yield* execute(1, enroll())
      const { jobId } = yield* importOf(2)
      const answer = client.submitJobInput({ jobId, input: { courseId: "algebra" } })
      expect(yield* Effect.flip(answer)).toMatchObject({ _tag: "InvalidJobState", status: "working" })
      yield* client.updateJob({ jobId, status: "input_required", statusMessage: "Which course?" })
      expect(yield* answer).toMatchObject({ status: "working", result: { courseId: "algebra" } })
      const unknown = client.submitJobInput({ jobId: JobId.make("job_nope"), input: null })
      expect(yield* Effect.flip(unknown)).toMatchObject({ _tag: "UnknownJob" })
    }).pipe(Effect.provide(TestLearner))
  )
})
