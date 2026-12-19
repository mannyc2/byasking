import { describe, expect, it } from "@effect/vitest"
import { Effect, Ref, Result } from "effect"
import { CourseId, JobId, TokenId } from "@tutor/domain"
import { concerns, deliver, LIVE_PRINCIPAL_HEADER, type LiveAttachment, readLiveRequest } from "../src/index.ts"
import {
  ALGEBRA,
  enroll,
  execute,
  fakeSocket,
  LEARNER,
  principal,
  receivedBy,
  Recorded,
  TestLearner
} from "./support.ts"

const following = (courseId: CourseId | null): LiveAttachment => ({
  learnerId: LEARNER,
  tokenId: TokenId.make("tok_a"),
  courseId
})
const GEOMETRY = CourseId.make("geometry")

const headers = (values: Record<string, string>) => (name: string) => values[name] ?? null
const upgrade = { upgrade: "websocket", [LIVE_PRINCIPAL_HEADER]: JSON.stringify(principal) }

describe("readLiveRequest", () => {
  it("attaches the forwarded principal and the course the page follows", () => {
    const read = readLiveRequest(new URL("https://x/api/live?course=algebra"), headers(upgrade))
    expect(read).toEqual(Result.succeed(following(ALGEBRA)))
    expect(readLiveRequest(new URL("https://x/api/live"), headers(upgrade))).toEqual(Result.succeed(following(null)))
  })

  it("refuses what isn't a forwarded WebSocket upgrade", () => {
    const status = (url: string, values: Record<string, string>) =>
      Result.match(readLiveRequest(new URL(url), headers(values)), { onSuccess: () => 200, onFailure: (r) => r.status })
    expect(status("https://x/api/live", { [LIVE_PRINCIPAL_HEADER]: JSON.stringify(principal) })).toBe(426)
    expect(status("https://x/api/live", { upgrade: "websocket" })).toBe(401)
    expect(status("https://x/api/live", { upgrade: "websocket", [LIVE_PRINCIPAL_HEADER]: "{not json" })).toBe(401)
    expect(
      status("https://x/api/live", { ...upgrade, [LIVE_PRINCIPAL_HEADER]: JSON.stringify({ learnerId: 1 }) })
    ).toBe(401)
  })
})

describe("deliver", () => {
  it("sends a course's changes to its followers, and jobs to everyone", () => {
    const projection = { _tag: "ProjectionChanged", courseId: ALGEBRA, seq: 3 } as const
    const job = { _tag: "JobChanged", jobId: JobId.make("job_1"), status: "working" } as const
    expect(concerns(following(ALGEBRA), projection)).toBe(true)
    expect(concerns(following(GEOMETRY), projection)).toBe(false)
    expect(concerns(following(null), projection)).toBe(true)
    expect(concerns(following(GEOMETRY), job)).toBe(true)
  })

  it.effect("skips sockets without an attachment, and one broken socket doesn't stop the rest", () =>
    Effect.gen(function* () {
      const broken = fakeSocket(following(ALGEBRA), true)
      const stranger = fakeSocket(null)
      const ok = fakeSocket(following(ALGEBRA))
      const sent = yield* deliver([broken, stranger, ok], { _tag: "ProjectionChanged", courseId: ALGEBRA, seq: 1 })
      expect(sent).toBe(1)
      expect(ok.received.map((m) => JSON.parse(m))).toEqual([
        { _tag: "ProjectionChanged", courseId: "algebra", seq: 1 }
      ])
      expect(stranger.received).toEqual([])
    })
  )
})

describe("LiveHub on the learner's object", () => {
  it.effect("publishes what a write moved to the sockets following it", () =>
    Effect.gen(function* () {
      const algebra = fakeSocket(following(ALGEBRA))
      const geometry = fakeSocket(following(GEOMETRY))
      const everything = fakeSocket(following(null))
      yield* Recorded.use((r) => Ref.set(r.sockets, [algebra, geometry, everything]))
      yield* execute(1, enroll())
      yield* execute(2, enroll(GEOMETRY))
      expect(yield* receivedBy(everything, 2)).toEqual([
        { _tag: "ProjectionChanged", courseId: "algebra", seq: 1 },
        { _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }
      ])
      expect(yield* receivedBy(algebra, 1)).toEqual([{ _tag: "ProjectionChanged", courseId: "algebra", seq: 1 }])
      expect(yield* receivedBy(geometry, 1)).toEqual([{ _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }])
    }).pipe(Effect.provide(TestLearner))
  )
})
