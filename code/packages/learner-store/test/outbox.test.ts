import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import {
  AnalyticsKey,
  DRAIN_RETRY,
  LearnerObject,
  OutboxDispatcher,
  type OutboxMessage,
  OutboxRepo
} from "../src/index.ts"
import { check, client, enroll, execute, LEARNER, openSession, query, Recorded, TestLearner } from "./support.ts"

const sent = Recorded.use((r) => Ref.get(r.sent))
const alarm = Recorded.use((r) => Ref.get(r.alarm))
const runAlarm = LearnerObject.use((o) => o.alarm)
const reminders = query<{ available_at: number; payload: string; dispatched_at: number | null }>(
  "SELECT available_at, payload, dispatched_at FROM outbox WHERE channel = 'notification' ORDER BY id"
)
const facts = (messages: ReadonlyArray<OutboxMessage>) =>
  messages.flatMap((m) => (m.channel === "analytics" ? [m.fact] : []))

/** Enrols, opens a session and records one correct check: three facts, and a review due tomorrow. */
const learnSomething = Effect.gen(function* () {
  yield* execute(1, enroll())
  const session = yield* openSession(2)
  yield* execute(3, check(session, { misconceptions: ["sign_error"] }))
  return session
})

describe("outbox", () => {
  it.effect("carries one pseudonymous fact per event: a keyed cohort id, codes, no learner and no text", () =>
    Effect.gen(function* () {
      yield* learnSomething
      const ready = yield* OutboxRepo.use((o) => o.pending(100))
      const cohortId = yield* AnalyticsKey.use((k) => k.cohortOf(LEARNER))
      expect(cohortId).not.toContain(LEARNER)
      expect(facts(ready).map((f) => [f._tag, f.cohortId])).toEqual([
        ["Enrolled", cohortId],
        ["SessionStarted", cohortId],
        ["CheckRecorded", cohortId]
      ])
      expect(facts(ready)[2]).toMatchObject({ misconceptions: ["sign_error"], grader: "Agent", outcome: "correct" })
      const wire = JSON.stringify(ready)
      expect(wire).not.toContain(LEARNER)
      expect(wire).not.toContain("Algebra")
      expect(wire).not.toContain("Variables")
      expect(new Set(ready.map((m) => m.dedupeKey)).size).toBe(ready.length)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("schedules one review reminder per course, at its earliest due, replacing the last", () =>
    Effect.gen(function* () {
      yield* learnSomething
      const first = yield* reminders
      expect(first).toHaveLength(1)
      const due = (yield* client.view({})).courses[0]?.skills.find((s) => s.dueAt !== null)?.dueAt
      expect(first[0]?.available_at).toBe(due === undefined || due === null ? -1 : DateTime.toEpochMillis(due))
      expect(JSON.parse(first[0]?.payload ?? "{}")).toMatchObject({
        _tag: "ReviewDue",
        learnerId: LEARNER,
        dueCount: 1
      })

      // A day on, the first session has gone stale: the next check comes in a new one.
      yield* TestClock.adjust(Duration.days(1))
      yield* execute(5, check(yield* openSession(4)))
      const second = yield* reminders
      expect(second).toHaveLength(1)
      expect(second[0]?.available_at).toBeGreaterThan(first[0]?.available_at ?? 0)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("schedules no reminders while nudges are off", () =>
    Effect.gen(function* () {
      yield* client.setNudges({ enabled: false })
      expect(yield* client.settings({})).toEqual({ timeZone: "UTC", nudgesEnabled: false })
      yield* learnSomething
      expect(yield* reminders).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("the learner's alarm", () => {
  it.effect("is armed after a write for the earliest of the next outbox row and the next review", () =>
    Effect.gen(function* () {
      yield* learnSomething
      // Facts are ready now.
      expect(yield* alarm).toEqual(Option.some(DateTime.makeUnsafe(0)))
      yield* runAlarm
      // Then nothing is ready until the review falls due.
      const due = (yield* client.view({})).courses[0]?.skills.find((s) => s.dueAt !== null)?.dueAt ?? null
      expect(Option.map(yield* alarm, DateTime.toEpochMillis)).toEqual(
        Option.some(due === null ? -1 : DateTime.toEpochMillis(due))
      )
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("sends ready rows once, and the reminder when it falls due", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* runAlarm
      expect((yield* sent).map((m) => m.channel)).toEqual(["analytics", "analytics", "analytics"])
      yield* runAlarm
      expect(yield* sent).toHaveLength(3)

      yield* TestClock.adjust(Duration.days(1))
      yield* runAlarm
      const reminder = (yield* sent)[3]
      expect(reminder?.channel === "notification" && reminder.reminder).toMatchObject({
        _tag: "ReviewDue",
        learnerId: LEARNER,
        dueCount: 1
      })
      expect((yield* reminders)[0]?.dispatched_at).not.toBeNull()
      // Nothing is pending and nothing is due: the alarm is cleared.
      expect(yield* alarm).toEqual(Option.none())
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("keeps rows a queue refused, and tries again a minute later", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* Recorded.use((r) => Ref.set(r.refuseSends, true))
      yield* runAlarm
      expect(yield* sent).toEqual([])
      expect(yield* alarm).toEqual(Option.some(DateTime.addDuration(DateTime.makeUnsafe(0), DRAIN_RETRY)))
      yield* Recorded.use((r) => Ref.set(r.refuseSends, false))
      yield* runAlarm
      expect(yield* sent).toHaveLength(3)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("drops reminders that fall due while nudges are off", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* client.setNudges({ enabled: false })
      yield* TestClock.adjust(Duration.days(1))
      yield* runAlarm
      expect((yield* sent).map((m) => m.channel)).toEqual(["analytics", "analytics", "analytics"])
      expect((yield* reminders)[0]?.dispatched_at).not.toBeNull()
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("prunes rows sent more than a day ago", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* runAlarm
      yield* TestClock.adjust(Duration.days(3))
      yield* runAlarm
      expect(yield* query("SELECT id FROM outbox WHERE channel = 'analytics'")).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("OutboxDispatcher.fromQueues", () => {
  it.effect("splits a batch by channel and sends each part encoded, with its dedupe key", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* TestClock.adjust(Duration.days(1))
      const ready = yield* OutboxRepo.use((o) => o.pending(100))
      const notifications: Array<unknown> = []
      const analytics: Array<unknown> = []
      const dispatcher = OutboxDispatcher.fromQueues({
        notifications: (batch) => Effect.sync(() => void notifications.push(...batch)),
        analytics: (batch) => Effect.sync(() => void analytics.push(...batch))
      })
      yield* dispatcher.send(ready)
      expect(analytics).toHaveLength(3)
      expect(analytics[0]).toMatchObject({ _tag: "Enrolled", seq: 1, occurredAt: 0 })
      expect(notifications).toEqual([
        expect.objectContaining({
          _tag: "ReviewDue",
          dedupeKey: expect.stringMatching(/^review:lrn_.*:\d+$/),
          learnerId: LEARNER,
          dueCount: 1
        })
      ])
    }).pipe(Effect.provide(TestLearner))
  )
})
