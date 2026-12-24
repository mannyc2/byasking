import { describe, expect } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, Level, TokenId } from "@tutor/domain"
import { EventJournal, LearnerLimits } from "../src/index.ts"
import {
  ALGEBRA,
  check,
  client,
  enroll,
  EQS,
  execute,
  key,
  openSession,
  principal,
  query,
  TestLearner,
  VARS
} from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const withLimits =
  (limits: Partial<typeof LearnerLimits.Service>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      const current = yield* LearnerLimits
      return yield* Effect.provideService(effect, LearnerLimits, { ...current, ...limits })
    })

const skillView = Effect.map(client.view({}), (v) => v.courses[0]?.skills.find((s) => s.skillId === VARS))

const test = testOver(TestLearner)

describe("event journal", () => {
  test("appends a command's events under its key and projects them", function* () {
    const outcome = yield* execute(1, enroll())
    expect(outcome).toMatchObject({ seq: 1, otherAgent: null })
    expect(outcome.events.map((e) => e._tag)).toEqual(["Enrolled"])
    const records = yield* EventJournal.use((j) => j.readAll)
    expect(records).toMatchObject([{ seq: 1, eventId: key(1), actor: { tokenId: "tok_a", agent: "claude_code" } }])
    const view = yield* client.view({})
    expect(view.courses).toMatchObject([
      { courseId: ALGEBRA, title: "Algebra", skills: [{ skillId: EQS }, { skillId: VARS }] }
    ])
  })

  test("keeps a learner's history per skill", function* () {
    yield* execute(1, enroll())
    const session = yield* openSession(2)
    yield* execute(3, check(session))
    yield* execute(4, check(session, { skillId: EQS, outcome: "wrong" }))
    const history = yield* client.history({ courseId: ALGEBRA, skillId: VARS })
    expect(history.map((r) => r.event._tag)).toEqual(["CheckRecorded"])
    expect(history[0]?.eventId).toBe(key(3))
  })
})

describe("idempotency", () => {
  test("replays a retry's answer without appending again", function* () {
    const first = yield* execute(1, enroll())
    const retry = yield* execute(1, enroll())
    expect(retry).toEqual(first)
    const rows = yield* query<{ n: number }>("SELECT count(*) AS n FROM events")
    expect(rows[0]?.n).toBe(1)
  })

  test("refuses a key reused with other arguments", function* () {
    yield* execute(1, enroll())
    const error = yield* Effect.flip(execute(1, enroll(CourseId.make("geometry"))))
    expect(error._tag).toBe("IdempotencyConflict")
    expect((yield* client.view({})).courses).toHaveLength(1)
  })

  test("still refuses a key once its answer has left the window", function* () {
    yield* execute(1, enroll())
    yield* TestClock.adjust(Duration.hours(25))
    const error = yield* Effect.flip(execute(1, enroll()))
    expect(error._tag).toBe("IdempotencyConflict")
  })
})

describe("GCRA rate limit", () => {
  test("lets a token burst, then spaces its writes by the emission interval", function* () {
    const limited = withLimits({ writesPerToken: { count: 2, period: Duration.minutes(1), burst: 2 } })
    yield* limited(execute(1, enroll()))
    yield* limited(execute(2, enroll(CourseId.make("geometry"))))
    const error = yield* Effect.flip(limited(execute(3, enroll(CourseId.make("calculus")))))
    expect(error).toMatchObject({ _tag: "RateLimited", retryInSeconds: 30 })
    // The refused write spent nothing: it rolled back with its transaction.
    expect((yield* client.view({})).courses).toHaveLength(2)

    yield* TestClock.adjust(Duration.seconds(30))
    yield* limited(execute(3, enroll(CourseId.make("calculus"))))
    // Another token has its own bucket.
    yield* limited(execute(4, enroll(CourseId.make("logic")), { ...principal, tokenId: TokenId.make("tok_b") }))
  })

  test("caps the learner's writes across tokens", function* () {
    const limited = withLimits({ writesPerLearner: { count: 1, period: Duration.hours(1), burst: 1 } })
    yield* limited(execute(1, enroll()))
    const other = { ...principal, tokenId: TokenId.make("tok_b") }
    const error = yield* Effect.flip(limited(execute(2, enroll(CourseId.make("geometry")), other)))
    expect(error._tag).toBe("RateLimited")
  })
})

describe("commands", () => {
  test("adds a misconception on a check and resolves it on a later one", function* () {
    yield* execute(1, enroll())
    const session = yield* openSession(2)
    yield* execute(3, check(session, { outcome: "wrong", misconceptions: ["sign_error", "drops_terms"] }))
    expect((yield* skillView)?.misconceptions).toEqual(["sign_error", "drops_terms"])
    yield* execute(4, check(session, { resolvedMisconceptions: ["sign_error"] }))
    expect((yield* skillView)?.misconceptions).toEqual(["drops_terms"])
  })

  test("voids a check: it stops counting, once", function* () {
    yield* execute(1, enroll())
    const session = yield* openSession(2)
    yield* execute(3, check(session, { misconceptions: ["sign_error"] }))
    const voided = yield* execute(4, { _tag: "VoidCheck", courseId: ALGEBRA, skillId: VARS, checkId: key(3) })
    expect(voided.events.map((e) => e._tag)).toEqual(["CheckVoided"])
    const again = yield* execute(5, { _tag: "VoidCheck", courseId: ALGEBRA, skillId: VARS, checkId: key(3) })
    expect(again.events).toEqual([])
  })

  test("refuses what the projection doesn't allow, with the domain's errors", function* () {
    expect((yield* Effect.flip(execute(1, { _tag: "StartSession", courseId: ALGEBRA })))._tag).toBe("UnknownCourse")
    yield* execute(2, enroll())
    expect((yield* Effect.flip(execute(3, enroll())))._tag).toBe("CoursePinned")
    const session = yield* openSession(4)
    const stale = yield* Effect.flip(
      execute(5, {
        _tag: "ChangeLevel",
        session,
        skillId: VARS,
        expectedLevel: Level.make(2),
        to: Level.make(3)
      })
    )
    expect(stale._tag).toBe("StaleLevel")
    yield* execute(6, { _tag: "EndSession", session, focusNext: EQS, nextStep: "Try two-step equations" })
    expect((yield* Effect.flip(execute(7, check(session))))._tag).toBe("SessionClosed")
  })

  test("tells an agent when another one has the course open", function* () {
    yield* execute(1, enroll())
    yield* openSession(2)
    const other = { ...principal, tokenId: TokenId.make("tok_b"), agent: "cursor" as const }
    const outcome = yield* execute(3, { _tag: "StartSession", courseId: ALGEBRA }, other)
    expect(outcome.otherAgent).toBe("claude_code")
  })

  test("enforces the enrolment quota", function* () {
    const limited = withLimits({ maxEnrolments: 1 })
    yield* limited(execute(1, enroll()))
    const error = yield* Effect.flip(limited(execute(2, enroll(CourseId.make("geometry")))))
    expect(error).toMatchObject({ _tag: "QuotaExceeded", quota: "enrolments", limit: 1 })
  })
})
