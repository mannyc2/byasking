import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect } from "effect"
import { CourseId, TurnId } from "@tutor/domain"
import type { TranscriptTurn } from "@tutor/core"
import { LearnerLimits, type Limits } from "../src/index.ts"
import { ALGEBRA, client, enroll, execute, key, openSession, principal, query, TestLearner } from "./support.ts"

const turn = (id: string, at: number, externalSessionId = "conv-1"): TranscriptTurn => ({
  turnId: TurnId.make(id),
  externalSessionId,
  courseId: ALGEBRA,
  sessionId: null,
  role: at % 2 === 0 ? "learner" : "tutor",
  text: `turn ${id}`,
  source: "claude_ai",
  occurredAt: DateTime.makeUnsafe(at)
})

const withLimits = (limits: Partial<Limits>) =>
  Effect.provideService(LearnerLimits, { ...LearnerLimits.defaultValue(), ...limits })
const stored = query<{ turns: number; bytes: number }>("SELECT turn_count turns, turn_bytes bytes FROM learner")

describe("transcripts", () => {
  it.effect("append idempotently on (external session, turn)", () =>
    Effect.gen(function* () {
      expect(yield* client.appendTurns({ principal, turns: [turn("t1", 1000), turn("t2", 2000)] })).toEqual({
        inserted: 2,
        duplicates: 0
      })
      // A retry, plus one new turn, plus a turn with a known id in another conversation.
      const again = yield* client.appendTurns({
        principal,
        turns: [turn("t1", 1000), turn("t2", 2000), turn("t3", 3000), turn("t1", 500, "conv-2")]
      })
      expect(again).toEqual({ inserted: 2, duplicates: 2 })
      const listed = yield* client.listTurns({ externalSessionId: "conv-1", limit: 10, after: null })
      expect(listed.map((t) => t.turnId)).toEqual(["t1", "t2", "t3"])
      expect(listed[0]).toEqual(turn("t1", 1000))
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("list in order, a page at a time", () =>
    Effect.gen(function* () {
      yield* client.appendTurns({ principal, turns: [turn("t3", 3000), turn("t1", 1000), turn("t2", 2000)] })
      const first = yield* client.listTurns({ externalSessionId: "conv-1", limit: 2, after: null })
      expect(first.map((t) => t.turnId)).toEqual(["t1", "t2"])
      const last = first[first.length - 1]
      if (last === undefined) return yield* Effect.die("empty page")
      const next = yield* client.listTurns({
        externalSessionId: "conv-1",
        limit: 2,
        after: { occurredAt: last.occurredAt, turnId: last.turnId }
      })
      expect(next.map((t) => t.turnId)).toEqual(["t3"])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("refuse more turns in one append than the limit", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        client
          .appendTurns({ principal, turns: [turn("t1", 1), turn("t2", 2), turn("t3", 3)] })
          .pipe(withLimits({ maxTurnsPerAppend: 2 }))
      )
      expect(error).toMatchObject({ _tag: "QuotaExceeded", quota: "turnsPerAppend", limit: 2 })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("take the largest append allowed, within what a Durable Object binds per statement", () =>
    Effect.gen(function* () {
      const turns = Array.from({ length: 500 }, (_, i) => turn(`t${i}`, i))
      expect(yield* client.appendTurns({ principal, turns })).toEqual({ inserted: 500, duplicates: 0 })
      expect(yield* client.appendTurns({ principal, turns })).toEqual({ inserted: 0, duplicates: 500 })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("spend the caller's write allowance", () =>
    Effect.gen(function* () {
      const append = (id: string) => client.appendTurns({ principal, turns: [turn(id, 1)] })
      const error = yield* Effect.flip(Effect.forEach(["t1", "t2", "t3"], append)).pipe(
        withLimits({ writesPerToken: { count: 60, period: Duration.minutes(1), burst: 2 } })
      )
      expect(error).toMatchObject({ _tag: "RateLimited" })
      expect(yield* stored).toEqual([{ turns: 2, bytes: 14 }])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("stop at the learner's quota of turns and of bytes, storing none of what went over", () =>
    Effect.gen(function* () {
      const append = (...ids: ReadonlyArray<string>) =>
        client.appendTurns({ principal, turns: ids.map((id, i) => turn(id, i)) })
      yield* append("t1", "t2")
      const overTurns = yield* Effect.flip(append("t3", "t4")).pipe(withLimits({ maxTranscriptTurns: 3 }))
      expect(overTurns).toMatchObject({ _tag: "QuotaExceeded", quota: "transcriptTurns", limit: 3 })
      const overBytes = yield* Effect.flip(append("t3")).pipe(withLimits({ maxTranscriptBytes: 20 }))
      expect(overBytes).toMatchObject({ _tag: "QuotaExceeded", quota: "transcriptBytes", limit: 20 })
      expect(yield* stored).toEqual([{ turns: 2, bytes: 14 }])
      // A retry of what is stored adds nothing, so a full quota doesn't refuse it.
      const retried = yield* append("t1", "t2").pipe(withLimits({ maxTranscriptTurns: 1 }))
      expect(retried).toEqual({ inserted: 0, duplicates: 2 })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("go with their course when it is deleted, along with its sessions and diagrams", () =>
    Effect.gen(function* () {
      const GEOMETRY = CourseId.make("geometry")
      yield* execute(1, enroll())
      yield* execute(2, enroll(GEOMETRY))
      const session = yield* openSession(3)
      yield* openSession(4, GEOMETRY)
      yield* client.appendTurns({
        principal,
        turns: [
          turn("by course", 1),
          { ...turn("by session", 2), courseId: null, sessionId: session },
          { ...turn("another course", 3), courseId: GEOMETRY },
          { ...turn("no course", 4), courseId: null }
        ]
      })
      yield* query(`INSERT INTO diagrams (diagram_id, course_id, skill_id, revision, body, updated_at)
        VALUES ('d1', 'algebra', 'vars', 1, '{}', 0), ('d2', 'geometry', 'vars', 1, '{}', 0)`)
      yield* client.deleteCourse({ principal, input: { eventId: key(5), courseId: ALGEBRA } })
      expect(yield* query("SELECT turn_id FROM transcript_turns ORDER BY occurred_at")).toEqual([
        { turn_id: "another course" },
        { turn_id: "no course" }
      ])
      expect(yield* query("SELECT course_id FROM sessions")).toEqual([{ course_id: "geometry" }])
      expect(yield* query("SELECT diagram_id FROM diagrams")).toEqual([{ diagram_id: "d2" }])
      expect(yield* stored).toEqual([{ turns: 2, bytes: "turn another course".length + "turn no course".length }])
    }).pipe(Effect.provide(TestLearner))
  )
})
