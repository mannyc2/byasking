import { describe, expect, it } from "@effect/vitest"
import { Effect, Ref, Result } from "effect"
import { CourseId, JobId, TokenId } from "@tutor/domain"
import {
  closeReply,
  concerns,
  deliver,
  LIVE_PRINCIPAL_HEADER,
  type LiveAttachment,
  MAX_LIVE_SOCKETS,
  readLiveRequest
} from "../src/index.ts"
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
    const read = readLiveRequest(new URL("https://x/api/live?course=algebra"), headers(upgrade), 0)
    expect(read).toEqual(Result.succeed(following(ALGEBRA)))
    expect(readLiveRequest(new URL("https://x/api/live"), headers(upgrade), 0)).toEqual(Result.succeed(following(null)))
  })

  it("refuses what isn't a forwarded WebSocket upgrade", () => {
    const status = (url: string, values: Record<string, string>) =>
      Result.match(readLiveRequest(new URL(url), headers(values), 0), {
        onSuccess: () => 200,
        onFailure: (r) => r.status
      })
    expect(status("https://x/api/live", { [LIVE_PRINCIPAL_HEADER]: JSON.stringify(principal) })).toBe(426)
    expect(status("https://x/api/live", { upgrade: "websocket" })).toBe(401)
    expect(status("https://x/api/live", { upgrade: "websocket", [LIVE_PRINCIPAL_HEADER]: "{not json" })).toBe(401)
    expect(
      status("https://x/api/live", { ...upgrade, [LIVE_PRINCIPAL_HEADER]: JSON.stringify({ learnerId: 1 }) })
    ).toBe(401)
  })
})

describe("a learner's sockets", () => {
  it("are capped: the page after the last one that fits is refused", () => {
    const status = (open: number) =>
      Result.match(readLiveRequest(new URL("https://x/api/live"), headers(upgrade), open), {
        onSuccess: () => 101,
        onFailure: (r) => r.status
      })
    expect(status(MAX_LIVE_SOCKETS - 1)).toBe(101)
    expect(status(MAX_LIVE_SOCKETS)).toBe(429)
  })

  it("are closed with a code that may be sent, whatever the page's was", () => {
    expect(closeReply(1000, "page closed")).toEqual({ code: 1000, reason: "page closed" })
    expect(closeReply(4001, "")).toEqual({ code: 4001, reason: "" })
    for (const code of [1001, 1005, 1006, 1011, 1015, 2999, 5000]) {
      expect(closeReply(code, "going away")).toEqual({ code: 1000, reason: "" })
    }
    expect(closeReply(1000, "é".repeat(61)).reason).toHaveLength(61)
    expect(closeReply(1000, "é".repeat(62)).reason).toBe("")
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
  it.effect("has sent what a write moved to the sockets following it by the time the write answers", () =>
    Effect.gen(function* () {
      const algebra = fakeSocket(following(ALGEBRA))
      const geometry = fakeSocket(following(GEOMETRY))
      const everything = fakeSocket(following(null))
      yield* Recorded.use((r) => Ref.set(r.sockets, [algebra, geometry, everything]))
      yield* execute(1, enroll())
      yield* execute(2, enroll(GEOMETRY))
      expect(receivedBy(everything)).toEqual([
        { _tag: "ProjectionChanged", courseId: "algebra", seq: 1 },
        { _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }
      ])
      expect(receivedBy(algebra)).toEqual([{ _tag: "ProjectionChanged", courseId: "algebra", seq: 1 }])
      expect(receivedBy(geometry)).toEqual([{ _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }])
    }).pipe(Effect.provide(TestLearner))
  )
})
