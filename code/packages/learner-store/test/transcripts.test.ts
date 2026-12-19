import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect } from "effect"
import { TurnId } from "@tutor/domain"
import type { TranscriptTurn } from "@tutor/core"
import { LearnerLimits } from "../src/index.ts"
import { ALGEBRA, client, TestLearner } from "./support.ts"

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

describe("transcripts", () => {
  it.effect("append idempotently on (external session, turn)", () =>
    Effect.gen(function* () {
      expect(yield* client.appendTurns({ turns: [turn("t1", 1000), turn("t2", 2000)] })).toEqual({
        inserted: 2,
        duplicates: 0
      })
      // A retry, plus one new turn, plus a turn with a known id in another conversation.
      const again = yield* client.appendTurns({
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
      yield* client.appendTurns({ turns: [turn("t3", 3000), turn("t1", 1000), turn("t2", 2000)] })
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
          .appendTurns({ turns: [turn("t1", 1), turn("t2", 2), turn("t3", 3)] })
          .pipe(Effect.provideService(LearnerLimits, { ...LearnerLimits.defaultValue(), maxTurnsPerAppend: 2 }))
      )
      expect(error).toMatchObject({ _tag: "QuotaExceeded", quota: "turnsPerAppend", limit: 2 })
    }).pipe(Effect.provide(TestLearner))
  )
})
