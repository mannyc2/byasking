import { describe, expect } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { Level, type SessionHandle } from "@tutor/domain"
import { LearnerObject, SESSION_STALE_AFTER } from "../src/index.ts"
import {
  ALGEBRA,
  check,
  client,
  endSession,
  enroll,
  key,
  openSession,
  principal,
  query,
  TestLearner,
  VARS
} from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

/** Every write an agent makes on a session it holds. */
const writes: Record<string, (session: SessionHandle) => Effect.Effect<object, object, LearnerObject>> = {
  record_check: (session: SessionHandle) => check(10, session),
  request_level_change: (sessionId: SessionHandle) =>
    client.requestLevelChange({
      principal,
      input: { eventId: key(10), sessionId, skillId: VARS, expectedLevel: Level.make(0), to: Level.make(0) }
    }),
  end_session: (session: SessionHandle) => endSession(10, session, { nextStep: "Solve one for x" })
}

const rows = query<{ session_id: string; last_seen_at: number; ended_at: number | null }>(
  "SELECT session_id, last_seen_at, ended_at FROM sessions ORDER BY started_at"
)
const alarm = LearnerObject.use((object) => object.alarm)
const tutoring = Effect.andThen(enroll(1), openSession(2))

const test = testOver(TestLearner)

describe("a session left idle", () => {
  for (const [tool, write] of Object.entries(writes)) {
    test(`still takes ${tool} at two hours`, function* () {
      const session = yield* tutoring
      yield* TestClock.adjust(SESSION_STALE_AFTER)
      yield* write(session)
    })

    test(`refuses ${tool} past two hours, before and after the alarm closes it`, function* () {
      const session = yield* tutoring
      yield* TestClock.adjust(Duration.toMillis(SESSION_STALE_AFTER) + 1)
      const closed = { _tag: "SessionClosed", session }
      expect(yield* Effect.flip(write(session))).toMatchObject(closed)
      yield* alarm
      expect(yield* Effect.flip(write(session))).toMatchObject(closed)
      // It closed when it was last seen, and nothing has opened it again.
      expect(yield* rows).toEqual([{ session_id: session, last_seen_at: 0, ended_at: 0 }])
      expect(yield* query("SELECT type FROM events ORDER BY seq")).toEqual([
        { type: "Enrolled" },
        { type: "SessionStarted" }
      ])
    })
  }

  test("isn't one if its stage was in use", function* () {
    const session = yield* tutoring
    yield* TestClock.adjust(Duration.minutes(90))
    yield* client.steerSession({ sessionId: session, signal: "harder" })
    yield* TestClock.adjust(Duration.minutes(90))
    yield* check(10, session)
  })

  test("closes as of when it was last seen, whatever the course's later sessions leave for next time", function* () {
    const idle = yield* tutoring
    yield* TestClock.adjust(Duration.hours(3))
    const next = yield* openSession(4)
    yield* endSession(5, next, { nextStep: "Solve one for x" })
    yield* alarm
    const threeHours = Duration.toMillis("3 hours")
    expect(yield* rows).toEqual([
      { session_id: idle, last_seen_at: 0, ended_at: 0 },
      { session_id: next, last_seen_at: threeHours, ended_at: threeHours }
    ])
    expect(yield* client.getCourse({ principal, input: { courseId: ALGEBRA } })).toMatchObject({ activeAgent: null })
  })
})
