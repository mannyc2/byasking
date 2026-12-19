import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { JobId } from "@tutor/domain"
import { LearnerMethods, LearnerObject, serve } from "../src/index.ts"
import { client, enroll, key, principal, TestLearner } from "./support.ts"

describe("the Learner object's call boundary", () => {
  it.effect("answers declared failures as encoded failures the client decodes, typed", () =>
    Effect.gen(function* () {
      const wire = yield* LearnerObject.use((o) => o.call("getJob", { jobId: "job_missing" }))
      expect(wire).toEqual({ _tag: "Failure", error: { _tag: "UnknownJob", jobId: "job_missing" } })
      const error = yield* Effect.flip(client.getJob({ jobId: JobId.make("job_missing") }))
      expect(error.message).toContain("Fix:")
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("encodes successes for the stub: plain JSON, times as epoch milliseconds", () =>
    Effect.gen(function* () {
      const wire = yield* LearnerObject.use((o) =>
        o.call("execute", { principal, key: key(1), command: { ...enroll(), title: "Algebra" } })
      )
      expect(wire).toMatchObject({ _tag: "Success", value: { seq: 1, events: [{ _tag: "Enrolled", version: 1 }] } })
      const started = yield* LearnerObject.use((o) =>
        o.call("startJob", { kind: "import", ttlMs: null, statusMessage: null })
      )
      expect(started).toMatchObject({
        _tag: "Success",
        value: { createdAt: "1970-01-01T00:00:00.000Z", status: "working" }
      })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("treats a malformed call or an unknown method as a defect, not an answer", () =>
    Effect.gen(function* () {
      const malformed = yield* Effect.exit(LearnerObject.use((o) => o.call("getJob", { jobId: 42 })))
      expect(Exit.hasDies(malformed)).toBe(true)
      const unknown = yield* Effect.exit(LearnerObject.use((o) => o.call("dropTables", {})))
      expect(Exit.hasDies(unknown)).toBe(true)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("serve encodes only what the method declares", () =>
    Effect.gen(function* () {
      const handler = serve(LearnerMethods.setNudges, () => Effect.void)
      expect(yield* handler({ enabled: true })).toEqual({ _tag: "Success", value: undefined })
    })
  )
})
