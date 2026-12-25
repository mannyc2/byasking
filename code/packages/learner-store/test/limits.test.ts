import { describe, expect } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, TokenId } from "@tutor/domain"
import { ALGEBRA, client, enroll, principal, TestLearner, withLimits } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const [GEOMETRY, CALCULUS, LOGIC] = [CourseId.make("geometry"), CourseId.make("calculus"), CourseId.make("logic")]
const other = { ...principal, tokenId: TokenId.make("tok_b") }
const courses = Effect.map(client.listCourses({ principal, input: {} }), (listed) => listed.courses)

const test = testOver(TestLearner)

describe("the rate of writes", () => {
  test("lets a token burst, then spaces its writes by the emission interval", function* () {
    const limited = withLimits({ writesPerToken: { count: 2, period: Duration.minutes(1), burst: 2 } })
    yield* limited(enroll(1))
    yield* limited(enroll(2, GEOMETRY))
    expect(yield* Effect.flip(limited(enroll(3, CALCULUS)))).toMatchObject({
      _tag: "WriteRefused",
      reason: { _tag: "RateLimited", retryInSeconds: 30 }
    })
    // The refused write spent nothing: it rolled back with its transaction.
    expect(yield* courses).toHaveLength(2)

    yield* TestClock.adjust(Duration.seconds(30))
    yield* limited(enroll(3, CALCULUS))
    // Another token has its own bucket.
    yield* limited(enroll(4, LOGIC, other))
  })

  test("is capped for the learner, across their tokens", function* () {
    const limited = withLimits({ writesPerLearner: { count: 1, period: Duration.hours(1), burst: 1 } })
    yield* limited(enroll(1))
    expect(yield* Effect.flip(limited(enroll(2, GEOMETRY, other)))).toMatchObject({ reason: { _tag: "RateLimited" } })
  })
})

describe("the quota of courses", () => {
  test("refuses one more than the learner may have, and keeps the others", function* () {
    const limited = withLimits({ maxEnrolments: 1 })
    yield* limited(enroll(1))
    expect(yield* Effect.flip(limited(enroll(2, GEOMETRY)))).toMatchObject({
      _tag: "WriteRefused",
      reason: { _tag: "QuotaExceeded", quota: "enrolments", limit: 1 }
    })
    expect((yield* courses).map(({ courseId }) => courseId)).toEqual([ALGEBRA])
  })
})
