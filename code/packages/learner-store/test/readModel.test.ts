import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, HashMap, Layer } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, type EventId, HintCount, Level, PROJECTION_VERSION, SkillId } from "@tutor/domain"
import type { Principal } from "@tutor/core"
import { ReviewScheduler } from "@tutor/scheduler"
import { EventJournal, LearnerObject, LearnerTx, ProjectionStore } from "../src/index.ts"
import { ALGEBRA, client, EQS, key, LEARNER, principal, query, TestLearner, VARS } from "./support.ts"

const GEOMETRY = CourseId.make("geometry")
const other: Principal = { ...principal, client: "cursor", agent: "cursor" }

const course = (n: number, courseId: CourseId) =>
  client.createCourse({
    principal,
    input: {
      eventId: key(n),
      courseId,
      title: courseId,
      skills: [
        { id: VARS, name: "Variables", prerequisites: [] },
        { id: EQS, name: "Equations", prerequisites: [VARS] }
      ]
    }
  })

const start = (n: number, courseId: CourseId, who = principal) =>
  Effect.map(client.startSession({ principal: who, input: { eventId: key(n), courseId } }), (s) => s.sessionId)

type Check = Parameters<typeof client.recordCheck>[0]["input"]
const check = (n: number, sessionId: Check["sessionId"], fields: Partial<Check> = {}) =>
  client.recordCheck({
    principal,
    input: {
      eventId: key(n),
      sessionId,
      skillId: VARS,
      kind: "practice",
      outcome: "correct",
      prompted: false,
      hintCount: HintCount.make(0),
      targetLevel: Level.make(1),
      ...fields
    },
    grade: { outcome: fields.outcome ?? "correct", grader: { _tag: "Agent" } }
  })

/** Two courses, checks of every sort, a void, a level change, one session ended with a plan and two still going on. */
const aWeek = Effect.gen(function* () {
  yield* course(1, ALGEBRA)
  yield* course(2, GEOMETRY)
  const first = yield* start(3, ALGEBRA)
  yield* check(4, first, { outcome: "wrong", misconceptions: ["sign_error", "off_by_one"] })
  yield* check(5, first, { resolvedMisconceptions: ["sign_error"] })
  yield* check(6, first, { kind: "teachback" })
  yield* client.voidCheck({ principal, input: { eventId: key(7), checkId: key(6) } })
  yield* client.endSession({
    principal,
    input: { eventId: key(8), sessionId: first, focusNext: EQS, nextStep: "Solve one for x" }
  })
  yield* TestClock.adjust(Duration.days(2))
  const second = yield* start(9, ALGEBRA)
  yield* check(10, second)
  yield* client.requestLevelChange({
    principal,
    input: { eventId: key(11), sessionId: second, skillId: VARS, expectedLevel: Level.make(0), to: Level.make(1) }
  })
  yield* check(12, yield* start(13, GEOMETRY, other), { skillId: EQS })
}).pipe(Effect.orDie)

/** The projection as plain values: hash maps compare by their contents, in no order. */
const plain = (p: Effect.Success<typeof ProjectionStore.Service.load>) => ({
  courses: Object.fromEntries(HashMap.toEntries(p.courses)),
  skills: Object.fromEntries(
    HashMap.toEntries(p.skills).map(([k, { card, lastEvidenceAt, ...skill }]) => [
      `${k.courseId}/${k.skillId}`,
      {
        ...skill,
        card: { ...card, due: card.due === null ? null : DateTime.formatIso(card.due) },
        lastEvidenceAt: lastEvidenceAt === null ? null : DateTime.formatIso(lastEvidenceAt)
      }
    ])
  ),
  sessions: Object.fromEntries(
    HashMap.toEntries(p.sessions).map(([k, { lastSeenAt, startedAt, ...session }]) => [
      k,
      { ...session, lastSeenAt: DateTime.formatIso(lastSeenAt), startedAt: DateTime.formatIso(startedAt) }
    ])
  )
})

const loaded = Effect.map(
  ProjectionStore.use((p) => p.load),
  plain
)
const replayed = Effect.gen(function* () {
  const { timeZone } = yield* client.settings({})
  const { next } = yield* ReviewScheduler
  return plain(yield* EventJournal.use((j) => j.replay({ schedule: next, defaultTimeZone: timeZone })))
})

const reads = Effect.all({
  courses: client.listCourses({ principal }),
  algebra: client.getCourse({ principal, input: { courseId: ALGEBRA } }),
  due: client.getDueReviews({ principal, input: {} })
})

describe("the saved projection", () => {
  it.effect("is what replaying the log gives, after every kind of write", () =>
    Effect.gen(function* () {
      yield* aWeek
      const saved = yield* loaded
      expect(saved).toEqual(yield* replayed)
      expect(saved.courses).toMatchObject({ algebra: { lastFocusNext: EQS, lastNextStep: "Solve one for x" } })
      expect(Object.keys(saved.sessions)).toHaveLength(2)
      yield* client.deleteCourse({ principal, input: { eventId: key(20), courseId: GEOMETRY } })
      expect(yield* loaded).toEqual(yield* replayed)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("answers the reads: none of them looks at the log", () =>
    Effect.gen(function* () {
      yield* aWeek
      const before = yield* reads
      expect(before.courses.courses.map((c) => [c.courseId, c.activeAgent])).toEqual([
        ["geometry", "cursor"],
        ["algebra", "claude_code"]
      ])
      yield* query("DELETE FROM events")
      expect(yield* reads).toEqual(before)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("refuses a read that looks at the log without having asked for it", () =>
    Effect.gen(function* () {
      const blind = yield* LearnerTx.use((tx) => tx.read(principal))
      expect(() => blind.records).toThrow("given no events")
      const asked = yield* LearnerTx.use((tx) => tx.read(principal, Effect.succeed([])))
      expect(asked.records).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("is rebuilt when another version of the fold saved it, as the object wakes", () =>
    Effect.gen(function* () {
      yield* client.setNudges({ enabled: true })
      yield* aWeek
      const right = yield* loaded
      const spoil = query(`UPDATE skill_state SET level = 4, due_at = 1, evidence = '[]'`).pipe(
        Effect.andThen(query("DELETE FROM skill_state WHERE skill_id = 'eqs'")),
        Effect.andThen(
          query("INSERT INTO enrolments (course_id, title, version, enrolled_at) VALUES ('x', 'X', 1, 0)")
        ),
        Effect.andThen(query("UPDATE learner SET projection_version = -1"))
      )
      yield* spoil
      // A read heals it.
      yield* client.listCourses({ principal })
      expect(yield* loaded).toEqual(right)
      // So does waking, before any method or alarm has run.
      yield* spoil
      yield* Layer.build(Layer.fresh(LearnerObject.layer(LEARNER)))
      expect(yield* loaded).toEqual(right)
      expect(yield* query("SELECT projection_version v FROM learner")).toEqual([{ v: PROJECTION_VERSION }])
      const [reminder] = yield* query<{ at: number }>(
        "SELECT available_at at FROM outbox WHERE channel = 'notification' AND dispatched_at IS NULL"
      )
      const [due] = yield* query<{ at: number }>("SELECT min(due_at) at FROM skill_state")
      expect(reminder).toEqual(due)
    }).pipe(Effect.scoped, Effect.provide(TestLearner))
  )

  it.effect("follows the learner's time zone, which decides the day a check counts for", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(Duration.toMillis("22 hours"))
      yield* course(1, ALGEBRA)
      const session = yield* start(2, ALGEBRA)
      yield* check(3, session)
      yield* TestClock.adjust(Duration.hours(1))
      yield* check(4, session)
      const utc = yield* loaded
      // 22:00 and 23:00 UTC are one day in London, and two in Paris: midnight falls between them.
      yield* client.setTimeZone({ timeZone: "Europe/Paris" })
      const paris = yield* loaded
      expect(paris).toEqual(yield* replayed)
      expect(paris).not.toEqual(utc)
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("history and export", () => {
  it.effect("read the log: a skill's own events, and every event a page at a time", () =>
    Effect.gen(function* () {
      yield* aWeek
      const history = yield* client.getSkillHistory({ principal, input: { courseId: ALGEBRA, skillId: VARS } })
      expect(history.checks.map((c) => [c.checkId, c.voided])).toEqual([
        [key(10), false],
        [key(6), true],
        [key(5), false],
        [key(4), false]
      ])
      expect(history.levelChanges).toHaveLength(1)

      const all = yield* EventJournal.use((j) => j.readAll)
      const pages: Array<EventId> = []
      let afterSeq: number | null = 0
      while (afterSeq !== null) {
        const page: Effect.Success<ReturnType<typeof client.exportMyData>> = yield* client.exportMyData({
          principal,
          input: { afterSeq, limit: 4 }
        })
        expect(page.events.length).toBeLessThanOrEqual(4)
        pages.push(...page.events.map((e) => e.eventId))
        afterSeq = page.nextAfterSeq
      }
      expect(pages).toEqual(all.map((e) => e.eventId))
      const whole = yield* client.exportMyData({ principal, input: {} })
      expect(whole).toMatchObject({ nextAfterSeq: null })
      expect(whole.events).toHaveLength(all.length)
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("a large course", () => {
  it.effect("is saved and read whole, within what a Durable Object binds per statement", () =>
    Effect.gen(function* () {
      const skills = Array.from({ length: 120 }, (_, i) => ({
        id: SkillId.make(`s${i}`),
        name: `Skill ${i}`,
        prerequisites: i === 0 ? [] : [SkillId.make(`s${i - 1}`)]
      }))
      yield* client.createCourse({ principal, input: { eventId: key(1), courseId: ALGEBRA, title: "Big", skills } })
      const { skills: read } = yield* client.getCourse({ principal, input: { courseId: ALGEBRA } })
      expect(read.map((s) => s.skillId)).toEqual(skills.map((s) => s.id))
    }).pipe(Effect.provide(TestLearner))
  )
})
