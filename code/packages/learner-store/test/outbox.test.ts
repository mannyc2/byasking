import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { Level, SkillId } from "@tutor/domain"
import {
  AnalyticsKey,
  DRAIN_RETRY,
  LearnerObject,
  OutboxDispatcher,
  MAX_BATCH_BYTES,
  type OutboxMessage,
  OutboxRepo,
  queueBatches
} from "../src/index.ts"
import {
  ALGEBRA,
  check,
  client,
  enroll,
  EQS,
  execute,
  LEARNER,
  openSession,
  query,
  Recorded,
  TestLearner
} from "./support.ts"

const sent = Recorded.use((r) => Ref.get(r.sent))
const alarm = Recorded.use((r) => Ref.get(r.alarm))
const runAlarm = LearnerObject.use((o) => o.alarm)
const reminders = query<{ available_at: number; payload: string; dispatched_at: number | null }>(
  "SELECT available_at, payload, dispatched_at FROM outbox WHERE channel = 'notification' ORDER BY id"
)
/** When each skill is due, the soonest first. */
const dueTimes = query<{ due_at: number }>("SELECT due_at FROM skill_state WHERE due_at IS NOT NULL ORDER BY due_at")
const facts = (messages: ReadonlyArray<OutboxMessage>) =>
  messages.flatMap((m) => (m.channel === "analytics" ? [m.fact] : []))

/** Turns nudges on, enrols, opens a session and records one correct check: three facts, and a review due tomorrow. */
const learnSomething = Effect.gen(function* () {
  yield* client.setNudges({ enabled: true })
  yield* execute(1, enroll())
  const session = yield* openSession(2)
  yield* execute(3, check(session, { misconceptions: ["sign_error"] }))
  return session
})

describe("outbox", () => {
  it.effect("carries one pseudonymous fact per event: a keyed cohort id, codes, no learner and no text", () =>
    Effect.gen(function* () {
      yield* learnSomething
      const ready = yield* OutboxRepo.use((o) => o.pending("analytics", 100))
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
      // Off is how a learner starts.
      expect(yield* client.settings({})).toEqual({ timeZone: "UTC", nudgesEnabled: false })
      yield* execute(1, enroll())
      yield* execute(3, check(yield* openSession(2)))
      expect(yield* reminders).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("takes a write of any size, within what a Durable Object binds per statement", () =>
    Effect.gen(function* () {
      const skills = Array.from({ length: 60 }, (_, i) => ({
        id: SkillId.make(`s${i}`),
        name: `Skill ${i}`,
        prerequisites: []
      }))
      const placements = skills.map((s) => ({ skillId: s.id, level: Level.make(1) }))
      yield* execute(1, { _tag: "Enroll", courseId: ALGEBRA, title: "Algebra", skills, placements })
      expect((yield* client.view({})).courses[0]?.skills).toHaveLength(60)
      expect((yield* OutboxRepo.use((o) => o.pending("analytics", 100))).length).toBeGreaterThan(50)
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
      yield* Recorded.use((r) => Ref.set(r.refuseSends, ["analytics"]))
      yield* runAlarm
      expect(yield* sent).toEqual([])
      expect(yield* alarm).toEqual(Option.some(DateTime.addDuration(DateTime.makeUnsafe(0), DRAIN_RETRY)))
      yield* Recorded.use((r) => Ref.set(r.refuseSends, []))
      yield* runAlarm
      expect(yield* sent).toHaveLength(3)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("sends one channel's rows while the other's queue is down", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* TestClock.adjust(Duration.days(1))
      yield* Recorded.use((r) => Ref.set(r.refuseSends, ["analytics"]))
      yield* runAlarm
      yield* runAlarm
      expect((yield* sent).map((m) => m.channel)).toEqual(["notification"])
      yield* Recorded.use((r) => Ref.set(r.refuseSends, []))
      yield* runAlarm
      expect((yield* sent).map((m) => m.channel)).toEqual(["notification", "analytics", "analytics", "analytics"])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("reminds of a review that is still to come while another is overdue", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* runAlarm
      // VARS falls due a day on and is never reviewed. EQS is first checked just before that, so it falls due later.
      yield* TestClock.adjust(Duration.hours(23))
      yield* execute(5, check(yield* openSession(4), { skillId: EQS }))
      const [vars, eqs] = (yield* dueTimes).map((d) => d.due_at)
      yield* TestClock.adjust(Duration.hours(1))
      yield* runAlarm
      expect((yield* reminders).map((r) => [r.available_at, r.dispatched_at === null])).toEqual([
        [vars, false],
        [eqs, true]
      ])
      expect(Option.map(yield* alarm, DateTime.toEpochMillis)).toEqual(Option.some(eqs))
      yield* TestClock.adjust(Duration.hours(23))
      yield* runAlarm
      expect((yield* sent).flatMap((m) => (m.channel === "notification" ? [m.reminder.dueCount] : []))).toEqual([1, 2])
      expect(yield* alarm).toEqual(Option.none())
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("is armed for a review still to come while another is overdue, with nudges off", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* client.setNudges({ enabled: false })
      yield* TestClock.adjust(Duration.hours(23))
      yield* execute(5, check(yield* openSession(4), { skillId: EQS }))
      yield* TestClock.adjust(Duration.hours(2))
      yield* runAlarm
      const [, eqs] = (yield* dueTimes).map((d) => d.due_at)
      expect(Option.map(yield* alarm, DateTime.toEpochMillis)).toEqual(Option.some(eqs))
      expect((yield* sent).every((m) => m.channel === "analytics")).toBe(true)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("follows the nudges switch: off drops the pending reminder, on brings it back", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* runAlarm
      const pending = yield* reminders
      expect(pending).toHaveLength(1)
      yield* client.setNudges({ enabled: false })
      expect(yield* reminders).toEqual([])
      yield* client.setNudges({ enabled: true })
      expect(yield* reminders).toEqual(pending)
      expect(Option.map(yield* alarm, DateTime.toEpochMillis)).toEqual(Option.some(pending[0]?.available_at))
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("sends one reminder for every review already overdue when nudges are turned on, and not again", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* client.setNudges({ enabled: false })
      yield* TestClock.adjust(Duration.hours(1))
      yield* execute(5, check(yield* openSession(4), { skillId: EQS }))
      yield* TestClock.adjust(Duration.days(5))
      yield* runAlarm
      yield* client.setNudges({ enabled: true })
      expect(Option.map(yield* alarm, (at) => DateTime.toEpochMillis(at) <= Duration.toMillis("122 hours"))).toEqual(
        Option.some(true)
      )
      for (let day = 0; day < 4; day++) {
        yield* runAlarm
        yield* TestClock.adjust(Duration.days(1))
      }
      const sentReminders = (yield* sent).flatMap((m) => (m.channel === "notification" ? [m.reminder.dueCount] : []))
      expect(sentReminders).toEqual([2])
      expect(yield* alarm).toEqual(Option.none())
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("prunes rows sent more than a day ago, and the rate buckets that have filled up again", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* runAlarm
      expect(yield* query("SELECT key FROM rate_buckets")).not.toEqual([])
      yield* TestClock.adjust(Duration.days(3))
      yield* runAlarm
      expect(yield* query("SELECT id FROM outbox WHERE channel = 'analytics'")).toEqual([])
      expect(yield* query("SELECT key FROM rate_buckets")).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("OutboxDispatcher.fromQueues", () => {
  it.effect("splits a batch by channel and sends each part encoded, with its dedupe key", () =>
    Effect.gen(function* () {
      yield* learnSomething
      yield* TestClock.adjust(Duration.days(1))
      const ready = [
        ...(yield* OutboxRepo.use((o) => o.pending("notification", 100))),
        ...(yield* OutboxRepo.use((o) => o.pending("analytics", 100)))
      ]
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

describe("queueBatches", () => {
  it("keeps each batch within 100 messages and the byte cap, in order", () => {
    const sizes = (messages: ReadonlyArray<number>) => queueBatches(messages, (bytes) => bytes)
    expect(sizes([])).toEqual([])
    expect(sizes(Array.from({ length: 250 }, () => 1)).map((b) => b.length)).toEqual([100, 100, 50])
    const half = MAX_BATCH_BYTES / 2
    expect(sizes([half, half, half, 1])).toEqual([
      [half, half],
      [half, 1]
    ])
    expect(sizes([1, MAX_BATCH_BYTES + 1, 1])).toEqual([[1], [MAX_BATCH_BYTES + 1], [1]])
  })

  it.effect("marks each batch sent on its own, so a refused one doesn't send the others again", () =>
    Effect.gen(function* () {
      yield* learnSomething
      const big = "x".repeat(MAX_BATCH_BYTES)
      yield* query(`UPDATE outbox SET payload = json_set(payload, '$.padding', '${big}') WHERE channel = 'analytics'`)
      const calls = yield* Ref.make(0)
      const exit = yield* OutboxRepo.use((o) =>
        o.drain(
          "analytics",
          () =>
            Effect.flatMap(
              Ref.updateAndGet(calls, (n) => n + 1),
              (n) => (n === 2 ? Effect.fail("down") : Effect.void)
            ),
          100
        )
      ).pipe(Effect.flip)
      expect(exit).toBe("down")
      expect(yield* OutboxRepo.use((o) => o.pending("analytics", 100))).toHaveLength(2)
    }).pipe(Effect.provide(TestLearner))
  )
})
