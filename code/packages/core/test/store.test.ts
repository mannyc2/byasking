import { describe, expect } from "@effect/vitest"
import { DateTime, Effect, Layer, Ref } from "effect"
import { TestClock } from "effect/testing"
import {
  CourseId,
  Level,
  LevelChangeNotEarned,
  MasteryPolicy,
  SessionHandle,
  StaleLevel,
  TokenId,
  UnknownCheck,
  UnknownCourse
} from "@tutor/domain"
import {
  CreateCourse,
  type Grade,
  LearnerStore,
  LearnerStoreLive,
  LearnerTx,
  type Principal,
  type RecordCheck
} from "../src/index.ts"
import { emptyMemory, memoryTx } from "./memoryStore.ts"
import { course, everything, newCourse, principal, proofs, tables, uuid } from "./world.ts"
import { test } from "../../domain/test/effectTest.ts"

/** One learner's data, opened as any of their agents. */
const learnerIn = (memory: Ref.Ref<typeof emptyMemory>) => (caller: Principal) =>
  Effect.map(
    Layer.build(LearnerStoreLive.pipe(Layer.provide(Layer.succeed(LearnerTx, memoryTx(memory, caller))))),
    (services) => Effect.provideContext(LearnerStore, services)
  ).pipe(Effect.flatten)
const learner = Effect.map(Ref.make(emptyMemory), learnerIn)

const agentSaid: Grade = { outcome: "correct", grader: { _tag: "Agent" } }
const sessionId = SessionHandle.make(`s_${uuid(2)}`)
const check = (n: number, over: Partial<RecordCheck> = {}): RecordCheck => ({
  eventId: uuid(n),
  sessionId,
  skillId: tables,
  kind: "practice",
  outcome: "correct",
  prompted: false,
  hintCount: 0,
  targetLevel: Level.make(1),
  ...over
})

/** A course with one open session. */
const tutoring = Effect.gen(function* () {
  const open = yield* learner
  const store = yield* open(everything)
  yield* store.createCourse(
    CreateCourse.make({
      ...newCourse,
      courseId: course,
      skills: [
        { id: proofs, name: "Proofs", prerequisites: [tables] },
        { id: tables, name: "Truth tables", prerequisites: [] }
      ]
    })
  )
  yield* store.startSession({ eventId: uuid(2), courseId: course })
  return { open, store }
})

describe("a retried write", () => {
  test("gets its first answer and changes nothing", function* () {
    const { store } = yield* tutoring
    const first = yield* store.recordCheck({ ...check(3), grade: agentSaid })
    yield* store.recordCheck({ ...check(4), grade: agentSaid })
    expect(yield* store.recordCheck({ ...check(3), grade: agentSaid })).toEqual(first)
    expect((yield* store.exportMyData({})).events).toHaveLength(4)
  })

  test("is refused when the same eventId carries something else", function* () {
    const { store } = yield* tutoring
    yield* store.recordCheck({ ...check(3), grade: agentSaid })
    expect(yield* Effect.flip(store.recordCheck({ ...check(3, { skillId: proofs }), grade: agentSaid }))).toMatchObject(
      {
        _tag: "WriteRefused",
        reason: { _tag: "IdempotencyConflict", key: uuid(3) }
      }
    )
    expect(yield* Effect.flip(store.voidCheck({ eventId: uuid(3), checkId: uuid(3) }))).toMatchObject({
      _tag: "WriteRefused"
    })
  })
})

describe("starting a session", () => {
  test("names another agent on the course only while it was seen recently", function* () {
    const { open, store } = yield* tutoring
    const cursor = yield* open(principal(["tutor:write"], { tokenId: TokenId.make("tok_2"), agent: "cursor" }))
    expect((yield* cursor.startSession({ eventId: uuid(5), courseId: course })).otherAgent).toBe("claude_code")
    expect((yield* store.startSession({ eventId: uuid(6), courseId: course })).otherAgent).toBe("cursor")
    yield* TestClock.adjust("10 minutes")
    expect((yield* store.startSession({ eventId: uuid(7), courseId: course })).otherAgent).toBeNull()
  })

  test("doesn't count the caller's own earlier session as another agent", function* () {
    const { store } = yield* tutoring
    expect((yield* store.startSession({ eventId: uuid(5), courseId: course })).otherAgent).toBeNull()
  })

  test("opens on what the last session chose, with its open misconceptions", function* () {
    const { store } = yield* tutoring
    yield* store.recordCheck({ ...check(3, { misconceptions: ["mixes_up_or"] }), grade: agentSaid })
    yield* store.endSession({ eventId: uuid(4), sessionId, focusNext: proofs, nextStep: "Try a proof" })
    expect(yield* store.startSession({ eventId: uuid(5), courseId: course })).toMatchObject({
      focus: { skillId: proofs },
      nextStep: "Try a proof",
      openMisconceptions: [{ skillId: tables, code: "mixes_up_or" }]
    })
  })
})

describe("due reviews", () => {
  test("splits what is due from what comes later the same day", function* () {
    yield* TestClock.adjust("6 hours")
    const { store } = yield* tutoring
    const { dueAt } = yield* store.recordCheck({ ...check(3), grade: agentSaid })
    const due = dueAt ?? (yield* Effect.die("no review was planned"))
    expect(yield* store.getDueReviews({})).toEqual({ dueNow: [], dueLaterToday: [], nextDueAt: due })
    yield* TestClock.setTime(DateTime.toEpochMillis(due) - 60_000)
    expect(yield* store.getDueReviews({})).toMatchObject({ dueNow: [], dueLaterToday: [{ skillId: tables }] })
    yield* TestClock.adjust("1 minute")
    expect(yield* store.getDueReviews({ courseId: course })).toMatchObject({
      dueNow: [{ skillId: tables }],
      dueLaterToday: [],
      nextDueAt: null
    })
    expect((yield* store.listCourses).courses).toMatchObject([{ due: 1 }])
  })

  test("names the next review still to come while others are due now", function* () {
    const { store } = yield* tutoring
    const first =
      (yield* store.recordCheck({ ...check(3), grade: agentSaid })).dueAt ?? (yield* Effect.die("no review"))
    yield* TestClock.setTime(DateTime.toEpochMillis(first) + 60_000)
    const { dueAt } = yield* store.recordCheck({ ...check(4, { skillId: proofs }), grade: agentSaid })
    const next = dueAt ?? (yield* Effect.die("no review"))
    expect(yield* store.getDueReviews({})).toMatchObject({ dueNow: [{ skillId: tables }], nextDueAt: next })
    expect(DateTime.isGreaterThan(next, first)).toBe(true)
  })
})

describe("the list of courses", () => {
  test("puts the last one taught first, and says who is teaching it", function* () {
    const { store } = yield* tutoring
    const other = CourseId.make("ethics")
    yield* store.createCourse(
      CreateCourse.make({
        eventId: uuid(10),
        courseId: other,
        title: "Ethics",
        skills: [{ id: tables, name: "Virtue", prerequisites: [] }]
      })
    )
    const listed = Effect.map(store.listCourses, ({ courses }) =>
      courses.map(({ activeAgent, courseId, started }) => ({ activeAgent, courseId, started }))
    )
    expect(yield* listed).toEqual([
      { activeAgent: null, courseId: other, started: false },
      { activeAgent: "claude_code", courseId: course, started: false }
    ])
    // One check begins a course, though it leaves every level where it was.
    yield* store.recordCheck({ ...check(3), grade: agentSaid })
    yield* TestClock.adjust("11 minutes")
    expect(yield* listed).toEqual([
      { activeAgent: null, courseId: course, started: true },
      { activeAgent: null, courseId: other, started: false }
    ])
  })

  test("lists courses last touched at the same seq by courseId, whatever order they were made in", function* () {
    const ids = ["zeta", "mu", "alpha", "omega", "beta"].map((id) => CourseId.make(id))
    const memory = yield* Ref.make(emptyMemory)
    const store = yield* learnerIn(memory)(everything)
    yield* Effect.forEach(ids, (courseId, n) =>
      store.createCourse(
        CreateCourse.make({
          eventId: uuid(20 + n),
          courseId,
          title: "Logic",
          skills: [{ id: tables, name: "Truth tables", prerequisites: [] }]
        })
      )
    )
    yield* Ref.update(memory, (saved) => ({ ...saved, records: saved.records.map((r) => ({ ...r, seq: 1 })) }))
    expect((yield* store.listCourses).courses.map(({ courseId }) => courseId)).toEqual(ids.toSorted())
  })
})

describe("levels", () => {
  test("moves only from the level the caller saw, and only when it's earned", function* () {
    const { store } = yield* tutoring
    const raise = (n: number, from: number) =>
      store.requestLevelChange({
        eventId: uuid(n),
        sessionId,
        skillId: tables,
        expectedLevel: Level.make(from),
        to: Level.make(from + 1)
      })
    expect(yield* Effect.flip(raise(10, 0))).toBeInstanceOf(LevelChangeNotEarned)
    yield* store.recordCheck({ ...check(3), grade: agentSaid })
    expect(yield* store.recordCheck({ ...check(4), grade: agentSaid })).toMatchObject({
      raiseEligible: true,
      missing: []
    })
    expect(yield* raise(11, 0)).toMatchObject({ level: 1 })
    expect(yield* Effect.flip(raise(12, 0))).toBeInstanceOf(StaleLevel)
  })

  test("follows the policy in force", function* () {
    const { store } = yield* tutoring
    const lenient = { readyLevel: Level.make(1), raises: [{ correct: 1, unprompted: 0, otherDay: false, kinds: [] }] }
    expect(
      yield* store.recordCheck({ ...check(3), grade: agentSaid }).pipe(Effect.provideService(MasteryPolicy, lenient))
    ).toMatchObject({ raiseEligible: true })
    // A course counts a skill as learned from the level the policy calls ready to build on.
    const learned = Effect.map(store.listCourses, ({ courses }) => courses.map((each) => each.learned))
    yield* store
      .requestLevelChange({
        eventId: uuid(4),
        sessionId,
        skillId: tables,
        expectedLevel: Level.make(0),
        to: Level.make(1)
      })
      .pipe(Effect.provideService(MasteryPolicy, lenient))
    expect(yield* learned.pipe(Effect.provideService(MasteryPolicy, lenient))).toEqual([1])
    expect(yield* learned).toEqual([0])
  })
})

describe("undoing a check", () => {
  test("takes back what it did to the skill, once, and keeps it in the history", function* () {
    const { store } = yield* tutoring
    yield* store.recordCheck({ ...check(3, { misconceptions: ["mixes_up_or"] }), grade: agentSaid })
    expect(yield* store.voidCheck({ eventId: uuid(4), checkId: uuid(3) })).toEqual({
      skillId: tables,
      level: 0,
      dueAt: null,
      misconceptions: []
    })
    const { checks } = yield* store.getSkillHistory({ courseId: course, skillId: tables })
    expect(checks).toMatchObject([{ checkId: uuid(3), voided: true }])
    expect(yield* Effect.flip(store.voidCheck({ eventId: uuid(5), checkId: uuid(99) }))).toBeInstanceOf(UnknownCheck)
  })
})

describe("paging", () => {
  test("walks a skill's history newest first, without gaps or repeats", function* () {
    const { store } = yield* tutoring
    yield* Effect.forEach([3, 4, 5], (n) => store.recordCheck({ ...check(n), grade: agentSaid }))
    const about = { courseId: course, skillId: tables, limit: 2 }
    const first = yield* store.getSkillHistory(about)
    expect(first.checks.map((c) => c.checkId)).toEqual([uuid(5), uuid(4)])
    const before = first.nextBefore ?? (yield* Effect.die("there is a second page"))
    expect(yield* store.getSkillHistory({ ...about, before })).toMatchObject({
      checks: [{ checkId: uuid(3) }],
      nextBefore: null
    })
  })

  test("walks the export oldest first", function* () {
    const { store } = yield* tutoring
    yield* store.recordCheck({ ...check(3), grade: agentSaid })
    const first = yield* store.exportMyData({ limit: 2 })
    expect(first.events.map(({ event }) => event._tag)).toEqual(["Enrolled", "SessionStarted"])
    const afterSeq = first.nextAfterSeq ?? (yield* Effect.die("there is a second page"))
    expect(yield* store.exportMyData({ afterSeq, limit: 2 })).toMatchObject({
      events: [{ event: { _tag: "CheckRecorded" } }],
      nextAfterSeq: null
    })
  })
})

describe("deleting a course", () => {
  test("leaves nothing of it behind", function* () {
    const { store } = yield* tutoring
    yield* store.recordCheck({ ...check(3), grade: agentSaid })
    yield* store.deleteCourse({ eventId: uuid(4), courseId: course })
    expect(yield* store.exportMyData({})).toEqual({ events: [], nextAfterSeq: null })
    expect(yield* Effect.flip(store.getCourse({ courseId: course }))).toBeInstanceOf(UnknownCourse)
  })
})

describe("a course's active agent", () => {
  test("is whoever was last seen teaching it, until their session ends or goes quiet", function* () {
    const { open, store } = yield* tutoring
    const active = Effect.map(store.getCourse({ courseId: course }), (view) => view.activeAgent)
    expect(yield* active).toBe("claude_code")
    yield* TestClock.adjust("1 minute")
    const cursor = yield* open({ ...everything, tokenId: TokenId.make("tok_2"), agent: "cursor" })
    const { sessionId: second } = yield* cursor.startSession({ eventId: uuid(3), courseId: course })
    expect(yield* active).toBe("cursor")
    yield* cursor.endSession({ eventId: uuid(4), sessionId: second })
    expect(yield* active).toBe("claude_code")
    yield* TestClock.adjust("10 minutes")
    expect(yield* active).toBeNull()
  })
})
