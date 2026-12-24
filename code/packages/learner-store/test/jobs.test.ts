import { describe, expect } from "@effect/vitest"
import { DateTime, Duration, Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { JobId } from "@tutor/domain"
import { StartJobRequest } from "@tutor/core"
import { JobRepo } from "../src/index.ts"
import {
  ALGEBRA,
  client,
  enroll,
  fakeSocket,
  key,
  LEARNER,
  principal,
  receivedBy,
  Recorded,
  TestLearner
} from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const start = (ttl?: Duration.Duration) =>
  JobRepo.use((jobs) => jobs.start({ kind: "import", statusMessage: "Queued", ...(ttl === undefined ? {} : { ttl }) }))

const test = testOver(TestLearner)

describe("jobs", () => {
  test("run from working to completed, with progress on the way", function* () {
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
  })

  test("can't change once finished", function* () {
    const job = yield* start()
    yield* client.updateJob({ jobId: job.jobId, status: "failed", error: { reason: "bad file" } })
    const error = yield* Effect.flip(client.updateJob({ jobId: job.jobId, status: "working" }))
    expect(error).toMatchObject({ _tag: "InvalidJobState", status: "failed" })
    expect((yield* Effect.flip(client.cancelJob({ jobId: job.jobId })))._tag).toBe("InvalidJobState")
  })

  test("cancel while working", function* () {
    const job = yield* start()
    expect(yield* client.cancelJob({ jobId: job.jobId })).toMatchObject({ status: "cancelled" })
  })

  test("are gone after their TTL, and unknown ids are refused", function* () {
    const job = yield* start(Duration.minutes(1))
    const kept = yield* start()
    yield* TestClock.adjust(Duration.minutes(1))
    expect(yield* Effect.flip(client.getJob({ jobId: job.jobId }))).toMatchObject({
      _tag: "UnknownJob",
      jobId: job.jobId
    })
    expect((yield* client.listJobs({ limit: 10 })).map((j) => j.jobId)).toEqual([kept.jobId])
    const unknown = yield* Effect.flip(client.updateJob({ jobId: JobId.make("job_nope"), status: "completed" }))
    expect(unknown._tag).toBe("UnknownJob")
  })

  test("tell the live sockets each time one moves", function* () {
    yield* enroll(1)
    const socket = fakeSocket({ learnerId: LEARNER, tokenId: "tok_a", courseId: null })
    yield* Recorded.use((r) => Ref.set(r.sockets, [socket]))
    const job = yield* client.startImportJob({
      principal,
      request: StartJobRequest.cases.ImportSession.make({
        eventId: key(2),
        courseId: ALGEBRA,
        externalSessionId: "conv-1"
      })
    })
    yield* client.cancelJob({ jobId: job.jobId })
    expect(receivedBy(socket)).toEqual([
      { _tag: "JobChanged", jobId: job.jobId, status: "working" },
      { _tag: "JobChanged", jobId: job.jobId, status: "cancelled" }
    ])
  })
})
