import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { JobId } from "@tutor/domain"
import { LearnerMethods, LearnerObject, serve } from "../src/index.ts"
import { ALGEBRA, client, enroll, key, principal, TestLearner } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const test = testOver(TestLearner)

describe("the Learner object's call boundary", () => {
  test("answers declared failures as encoded failures the client decodes, typed", function* () {
    const wire = yield* LearnerObject.use((o) => o.call("getJob", { jobId: "job_missing" }))
    expect(wire).toEqual({ _tag: "Failure", error: { _tag: "UnknownJob", jobId: "job_missing" } })
    const error = yield* Effect.flip(client.getJob({ jobId: JobId.make("job_missing") }))
    expect(error.message).toContain("Fix:")
  })

  test("encodes successes for the stub as plain JSON, times included", function* () {
    yield* enroll(1)
    const course = yield* LearnerObject.use((o) => o.call("getCourse", { principal, input: { courseId: ALGEBRA } }))
    expect(course).toMatchObject({ _tag: "Success", value: { title: "Algebra", version: 1 } })
    const request = { _tag: "ImportSession", eventId: key(2), courseId: ALGEBRA, externalSessionId: "conv-1" }
    const started = yield* LearnerObject.use((o) => o.call("startJob", { principal, input: request }))
    expect(started).toMatchObject({
      _tag: "Success",
      value: { createdAt: "1970-01-01T00:00:00.000Z", status: "working" }
    })
  })

  test("treats a malformed call or an unknown method as a defect, not an answer", function* () {
    const malformed = yield* Effect.exit(LearnerObject.use((o) => o.call("getJob", { jobId: 42 })))
    expect(Exit.hasDies(malformed)).toBe(true)
    const unknown = yield* Effect.exit(LearnerObject.use((o) => o.call("dropTables", {})))
    expect(Exit.hasDies(unknown)).toBe(true)
  })

  it.effect("serve encodes only what the method declares", () =>
    Effect.gen(function* () {
      const handler = serve(LearnerMethods.deleteCourse, () => Effect.void)
      const wire = { principal, input: { eventId: key(1), courseId: ALGEBRA } }
      expect(yield* handler(wire)).toEqual({ _tag: "Success", value: undefined })
    })
  )
})
