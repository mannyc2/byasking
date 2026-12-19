import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { JobId } from "@tutor/domain"
import { client, fakeSocket, LEARNER, receivedBy, Recorded, TestLearner } from "./support.ts"

const start = (ttlMs: number | null = null) => client.startJob({ kind: "import", ttlMs, statusMessage: "Queued" })

describe("jobs", () => {
  it.effect("run from working to completed, with progress on the way", () =>
    Effect.gen(function* () {
      const job = yield* start()
      expect(job).toMatchObject({ kind: "import", status: "working", statusMessage: "Queued", progress: null })
      yield* TestClock.adjust(Duration.seconds(5))
      const halfway = yield* client.updateJob({
        jobId: job.jobId,
        progress: { done: 5, total: 10 },
        statusMessage: "Reading"
      })
      expect(halfway).toMatchObject({ status: "working", progress: { done: 5, total: 10 }, statusMessage: "Reading" })
      expect(DateTime.isGreaterThan(halfway.updatedAt, job.updatedAt)).toBe(true)
      const done = yield* client.updateJob({ jobId: job.jobId, status: "completed", result: { imported: 10 } })
      expect(done).toMatchObject({ status: "completed", result: { imported: 10 } })
      expect(yield* client.getJob({ jobId: job.jobId })).toEqual(done)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("can't change once finished", () =>
    Effect.gen(function* () {
      const job = yield* start()
      yield* client.updateJob({ jobId: job.jobId, status: "failed", error: { reason: "bad file" } })
      const error = yield* Effect.flip(client.updateJob({ jobId: job.jobId, status: "working" }))
      expect(error).toMatchObject({ _tag: "InvalidJobState", status: "failed" })
      expect((yield* Effect.flip(client.cancelJob({ jobId: job.jobId })))._tag).toBe("InvalidJobState")
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("cancel while working", () =>
    Effect.gen(function* () {
      const job = yield* start()
      expect(yield* client.cancelJob({ jobId: job.jobId })).toMatchObject({ status: "cancelled" })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("are gone after their TTL, and unknown ids are refused", () =>
    Effect.gen(function* () {
      const job = yield* start(60_000)
      const kept = yield* start()
      yield* TestClock.adjust(Duration.minutes(1))
      expect(yield* Effect.flip(client.getJob({ jobId: job.jobId }))).toMatchObject({
        _tag: "UnknownJob",
        jobId: job.jobId
      })
      expect((yield* client.listJobs({ limit: 10 })).map((j) => j.jobId)).toEqual([kept.jobId])
      const unknown = yield* Effect.flip(client.updateJob({ jobId: JobId.make("job_nope"), status: "completed" }))
      expect(unknown._tag).toBe("UnknownJob")
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("tell the live sockets each time one moves", () =>
    Effect.gen(function* () {
      const socket = fakeSocket({ learnerId: LEARNER, tokenId: "tok_a", courseId: null })
      yield* Recorded.use((r) => Ref.set(r.sockets, [socket]))
      const job = yield* start()
      yield* client.cancelJob({ jobId: job.jobId })
      expect(yield* receivedBy(socket, 2)).toEqual([
        { _tag: "JobChanged", jobId: job.jobId, status: "working" },
        { _tag: "JobChanged", jobId: job.jobId, status: "cancelled" }
      ])
    }).pipe(Effect.provide(TestLearner))
  )
})
