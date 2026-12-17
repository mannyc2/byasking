import { assert, describe, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Schema } from "effect"
import { McpProtocol, McpServer, McpTest, Toolkit } from "effect/ai"
import { TestClock } from "effect/testing"
import { canRaise, CheckKind, Level, Mastery, Outcome, SkillId } from "./domain.ts"
import { LearnerId } from "./domain.ts"
import { Tutor } from "./repo.ts"
import { ReviewScheduler } from "./scheduler.ts"
import { CurrentLearner, GetDueReviews, RaiseLevel, RecordCheck, TutorToolsLive } from "./tools.ts"

const mastery = (over: Partial<Mastery> = {}) => ({
  learnerId: LearnerId.make("l1"), skillId: SkillId.make("s1"), level: Level.make(2),
  stability: 1, difficulty: 5, dueAt: null, reps: 0, lapses: 0, updatedAt: DateTime.makeUnsafe(0), ...over
}) as Mastery

describe("ReviewScheduler.ladder", () => {
  // TestClock starts at epoch 0, so "now" is fully controlled.
  it.effect("third correct review is due in 7 days", () =>
    Effect.gen(function*() {
      yield* TestClock.adjust("10 days")
      const s = yield* ReviewScheduler
      const next = yield* s.next(mastery({ reps: 1 }), "correct")
      assert.strictEqual(DateTime.toEpochMillis(next.dueAt), (10 + 7) * 86_400_000)
    }).pipe(Effect.provide(ReviewScheduler.ladder)))
})

describe("level rules", () => {
  const Ev = Schema.Struct({ kind: CheckKind, outcome: Outcome, prompted: Schema.Boolean, day: Schema.Literals(["d1", "d2"]) })
  // Property: a raise to 5 is never allowed without a teachback.
  it.prop("L5 needs a teachback", [Schema.Array(Ev)], ([evidence]) => {
    const d = canRaise(Level.make(4), evidence.filter((e) => e.kind !== "teachback"), "d1")
    assert.strictEqual(d._tag, "Refused")
  })
})

describe("MCP tools", () => {
  const FakeTutor = Layer.succeed(Tutor, Tutor.of({
    due: () => Effect.succeed([mastery()]),
    recordCheck: () => Effect.succeed(mastery()),
    raiseLevel: () => Effect.succeed(mastery())
  }))
  const TestAuth = McpServer.middleware<{ provides: CurrentLearner }>()((effect) =>
    Effect.provideService(effect, CurrentLearner, { id: LearnerId.make("l1"), scopes: new Set(["tutor.read"] as const) }))
  const CanWrite = McpServer.visibility(() => Effect.map(CurrentLearner, (me) => me.scopes.has("tutor.write")))

  it.effect("read-only token cannot see write tools", () =>
    Effect.gen(function*() {
      const registrations = Layer.mergeAll(
        McpServer.toolkit(Toolkit.make(GetDueReviews)).pipe(Layer.provide(TestAuth.layer)),
        McpServer.toolkit(Toolkit.make(RecordCheck, RaiseLevel)).pipe(Layer.provide(CanWrite.combine(TestAuth).layer))
      ).pipe(Layer.provide(TutorToolsLive), Layer.provide(FakeTutor))
      const client = yield* McpTest.makeClient(registrations, { protocols: [McpProtocol.v2025_11_25] })
      const { tools } = yield* client.listTools()
      assert.deepStrictEqual(tools.map((t) => t.name), ["get_due_reviews"])
    }).pipe(Effect.scoped))
})
