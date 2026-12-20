import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Layer, Option, Ref, Schema } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, type EventId, SessionHandle } from "@tutor/domain"
import { BeatId, type StageScene } from "@tutor/domain/beat"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import { StageStore } from "@tutor/core/ports/StageStore"
import { BeatsRepo, LearnerSql, StageStoreSqlite } from "../src/repos/beats.ts"
import { SESSION_STALE_AFTER } from "../src/repos/sessions.ts"
import {
  ALGEBRA,
  enroll,
  execute,
  fakeSocket,
  key,
  LEARNER,
  openSession,
  principal,
  query,
  receivedBy,
  Recorded,
  TestLearner
} from "./support.ts"

/** The stage over a learner's real object and database, so its sessions are the ones their commands open. */
const TestStage = StageStoreSqlite.pipe(
  Layer.provideMerge(BeatsRepo.layer),
  Layer.provide(LearnerSql),
  Layer.provideMerge(TestLearner)
)

const part = (id: string) => ({ id, text: `Text of ${id}`, madeBy: "source" })
const map = {
  _tag: "ArgumentMap",
  label: "An argument",
  layout: "converging",
  premises: [part("p1"), part("p2")],
  conclusion: part("c")
}
const choices = [
  { value: "now", label: "Now" },
  { value: "later", label: "Later" }
]
const scenes: Record<StageScene["_tag"], Record<string, unknown>> = {
  ArgumentMap: { ...map, edges: [{ from: "p1", to: "c", against: true, signal: { state: "conflict" } }] },
  Timeline: {
    _tag: "Timeline",
    label: "A year",
    axis: "vertical",
    points: [
      { ...part("then"), when: { words: "399 BCE" } },
      { ...part("now"), when: { at: "2026-12-01T10:00:00.000Z", form: "relative" } }
    ]
  },
  CodeWalk: {
    _tag: "CodeWalk",
    label: "A fold",
    firstLine: 40,
    lines: [{ tokens: [{ kind: "plain", text: "  const all: Array<string> = []" }], signal: { link: "link1" } }]
  },
  Diagram: {
    _tag: "Diagram",
    label: "A loop",
    nodes: [part("a"), part("b")],
    edges: [{ from: "a", to: "b" }],
    outline: [{ text: "a leads to b", depth: 0 }],
    signals: { "a>b": { state: "agree" } },
    board: { direction: "right", shapes: { b: "diamond" } }
  },
  ArtifactBlocks: {
    _tag: "ArtifactBlocks",
    label: "Recall",
    blocks: [
      { _tag: "Prose", id: "intro", says: [{ text: "Recall falls." }] },
      {
        _tag: "LinePlot",
        id: "plot",
        label: "Recall",
        x: { from: 0, to: 7 },
        y: { from: 0, to: 1 },
        points: [
          { x: 0, y: 1 },
          { x: 7, y: 0.4 }
        ]
      },
      { _tag: "Choice", id: "pick", prompt: "When?", choices }
    ]
  },
  Passage: {
    _tag: "Passage",
    label: "The paradox",
    source: "Meno, Jowett",
    units: [{ ref: "80d", text: "And how will you inquire, Socrates?" }],
    phrases: [{ ref: "80d", words: "how will you inquire", signal: { link: "link1" } }]
  }
}

const decodeBeat = Schema.decodeUnknownSync(ShowBeat)
const beat = (sessionId: SessionHandle, n: number, over: Record<string, unknown> = {}) =>
  decodeBeat({
    eventId: key(n),
    sessionId,
    skillId: "vars",
    title: `Beat ${n}`,
    scene: map,
    captions: [{ text: "Two premises lead to it." }],
    ask: { _tag: "Stage", says: { text: "Which would you give up?" } },
    ...over
  })

/** A learner with a course and a session open on it, and their stage. */
const tutoring = Effect.gen(function* () {
  yield* execute(1, enroll())
  const session = yield* openSession(2)
  return { session, stage: yield* StageStore, repo: yield* BeatsRepo }
})

const countsOf = (courseId: CourseId) =>
  Effect.forEach(["stage_beats", "stage_answers", "stage_own_nodes", "stage_steers"], (table) =>
    query<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE course_id = '${courseId}'`).pipe(
      Effect.map((rows) => rows[0]?.n)
    )
  )

describe("the stage's tables", () => {
  it.effect("are made once, beside the migrated ones", () =>
    Effect.gen(function* () {
      const repo = yield* BeatsRepo
      yield* repo.ensureTables
      yield* repo.ensureTables
      const tables = yield* query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'stage_%' ORDER BY name"
      )
      expect(tables.map(({ name }) => name)).toEqual([
        "stage_answers",
        "stage_beats",
        "stage_own_nodes",
        "stage_steers"
      ])
    }).pipe(Effect.provide(TestStage))
  )
})

describe("beats", () => {
  it.effect.each(Object.entries(scenes))("keep a %s scene as it was shown", ([, scene]) =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const shown = yield* stage.showBeat(beat(session, 10, { scene }))
      expect(shown.scene).toEqual(beat(session, 10, { scene }).scene)
      expect(yield* stage.listBeats({ sessionId: session })).toEqual([shown])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("come back in the order they were shown, each once", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      for (const n of [12, 10, 11]) yield* stage.showBeat(beat(session, n))
      yield* stage.showBeat(beat(session, 10))
      const beats = yield* stage.listBeats({ sessionId: session })
      expect(beats.map(({ seq, title }) => [seq, title])).toEqual([
        [1, "Beat 12"],
        [2, "Beat 10"],
        [3, "Beat 11"]
      ])
      const reused = yield* Effect.flip(stage.showBeat(beat(session, 10, { title: "Another" })))
      expect(reused).toMatchObject({ _tag: "IdempotencyConflict", key: key(10) })
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("keep the tutor's marks, and the revision each one made", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const { beatId } = yield* stage.showBeat(beat(session, 10))
      const change = {
        eventId: key(11),
        sessionId: session,
        beatId,
        signals: [{ part: "p1", signal: { state: "agree" as const } }],
        focus: "c"
      }
      const { beat: marked } = yield* stage.updateStage(change)
      expect(marked).toMatchObject({ revision: 2, focus: "c", marks: change.signals })
      expect(yield* stage.updateStage(change)).toEqual({ beat: marked, added: [] })
      expect(yield* stage.listBeats({ sessionId: session })).toEqual([marked])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("need a session the learner has open, and a skill of its course", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const nowhere = SessionHandle.make("s_none")
      expect((yield* Effect.flip(stage.showBeat(beat(nowhere, 10))))._tag).toBe("SessionClosed")
      expect((yield* Effect.flip(stage.showBeat(beat(session, 10, { skillId: "sk_z" }))))._tag).toBe("UnknownSkill")
      yield* execute(3, { _tag: "EndSession", session, focusNext: null, nextStep: null })
      expect((yield* Effect.flip(stage.showBeat(beat(session, 10))))._tag).toBe("SessionClosed")
      expect((yield* Effect.flip(stage.readAnswer({ sessionId: session })))._tag).toBe("SessionClosed")
      expect(yield* countsOf(ALGEBRA)).toEqual([0, 0, 0, 0])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("keep their session alive, and stop when it has been idle too long", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const most = Duration.minutes(Duration.toMinutes(SESSION_STALE_AFTER) - 1)
      yield* TestClock.adjust(most)
      yield* stage.showBeat(beat(session, 10))
      yield* TestClock.adjust(most)
      yield* stage.steerSession({ sessionId: session, signal: "harder" })
      expect((yield* stage.courseStage({ courseId: ALGEBRA })).sessionId).toBe(session)
      yield* TestClock.adjust(SESSION_STALE_AFTER)
      yield* TestClock.adjust("1 second")
      expect((yield* Effect.flip(stage.showBeat(beat(session, 11))))._tag).toBe("SessionClosed")
      expect(yield* stage.courseStage({ courseId: ALGEBRA })).toMatchObject({ sessionId: null, beats: [] })
      expect((yield* stage.listBeats({ sessionId: session })).length).toBe(1)
    }).pipe(Effect.provide(TestStage))
  )
})

describe("answers", () => {
  const answer = (sessionId: SessionHandle, eventId: EventId, over: Record<string, unknown> = {}) => ({
    eventId,
    sessionId,
    beatId: BeatId.make(`beat_${key(10)}`),
    text: "The second one",
    confidence: "high" as const,
    ...over
  })

  it.effect("are kept once, with the learner's words on the map", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      yield* stage.showBeat(beat(session, 10))
      const sent = yield* stage.submitAnswer(answer(session, key(20)))
      yield* TestClock.adjust("1 minute")
      expect(yield* stage.submitAnswer(answer(session, key(20)))).toEqual(sent)
      expect(sent.ownNode).toMatchObject({ under: "c", text: "The second one", skillId: "vars" })
      const other = yield* Effect.flip(stage.submitAnswer(answer(session, key(20), { text: "The first" })))
      expect(other._tag).toBe("IdempotencyConflict")
      expect(yield* countsOf(ALGEBRA)).toEqual([1, 1, 1, 0])

      const second = yield* stage.submitAnswer(answer(session, key(21), { text: "No, the first" }))
      expect(yield* stage.readAnswer({ sessionId: session })).toEqual({
        beatId: second.answer.beatId,
        answer: second.answer,
        answered: true,
        steer: null
      })
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("leave nothing behind when they're refused", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      yield* stage.showBeat(beat(session, 10))
      const refused = yield* Effect.flip(
        stage.submitAnswer({ ...answer(session, key(20)), beatId: BeatId.make("beat_x") })
      )
      expect(refused._tag).toBe("UnknownBeat")
      expect(yield* countsOf(ALGEBRA)).toEqual([1, 0, 0, 0])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("come with the last steer, while the same beat is up", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      yield* stage.showBeat(beat(session, 10))
      yield* stage.steerSession({ sessionId: session, signal: "harder" })
      const steer = yield* stage.steerSession({ sessionId: session, signal: "just_tell_me" })
      expect((yield* stage.readAnswer({ sessionId: session })).steer).toEqual(steer)
      yield* stage.showBeat(beat(session, 11))
      expect((yield* stage.readAnswer({ sessionId: session })).steer).toBeNull()
    }).pipe(Effect.provide(TestStage))
  )
})

describe("the learner's own nodes", () => {
  it.effect("outlast the session, until they're taken back", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const { beatId } = yield* stage.showBeat(beat(session, 10))
      const { ownNode } = yield* stage.submitAnswer({ eventId: key(20), sessionId: session, beatId, text: "Mine" })
      yield* execute(3, { _tag: "EndSession", session, focusNext: null, nextStep: null })
      expect(yield* stage.listOwnNodes({ courseId: ALGEBRA })).toEqual([ownNode])
      expect(yield* stage.courseStage({ courseId: ALGEBRA })).toMatchObject({ sessionId: null, ownNodes: [ownNode] })

      const next = yield* openSession(4)
      yield* stage.removeOwnNode({ sessionId: next, nodeId: ownNode!.nodeId })
      expect(yield* stage.listOwnNodes({ courseId: ALGEBRA })).toEqual([])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("go with the course, and leave other courses' alone", () =>
    Effect.gen(function* () {
      const { repo, session, stage } = yield* tutoring
      const geometry = CourseId.make("geometry")
      yield* execute(5, enroll(geometry))
      const other = yield* openSession(6, geometry)
      for (const [sessionId, n] of [
        [session, 10],
        [other, 30]
      ] as const) {
        const { beatId } = yield* stage.showBeat(beat(sessionId, n))
        yield* stage.submitAnswer({ eventId: key(n + 1), sessionId, beatId, text: "Mine" })
        yield* stage.steerSession({ sessionId, signal: "easier" })
      }
      yield* repo.forgetCourse(ALGEBRA)
      expect(yield* countsOf(ALGEBRA)).toEqual([0, 0, 0, 0])
      expect(yield* countsOf(geometry)).toEqual([1, 1, 1, 1])
    }).pipe(Effect.provide(TestStage))
  )
})

describe("open pages", () => {
  it.effect("hear which beat is up after each write that went through", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      const { sockets } = yield* Recorded
      const here = fakeSocket({ learnerId: LEARNER, tokenId: principal.tokenId, courseId: ALGEBRA })
      yield* Ref.set(sockets, [here])
      const { beatId } = yield* stage.showBeat(beat(session, 10))
      yield* stage.updateStage({ eventId: key(11), sessionId: session, beatId, focus: "c" })
      yield* stage.submitAnswer({ eventId: key(12), sessionId: session, beatId, text: "Mine" })
      yield* Effect.flip(stage.updateStage({ eventId: key(13), sessionId: session, beatId, focus: "z" }))
      const change = { _tag: "DiagramChanged", diagramId: beatId, courseId: "algebra" }
      expect(receivedBy(here)).toEqual([
        { ...change, revision: 1 },
        { ...change, revision: 2 },
        { ...change, revision: 2 }
      ])
    }).pipe(Effect.provide(TestStage))
  )

  it.effect("read when a beat was shown as the moment it was", () =>
    Effect.gen(function* () {
      const { session, stage } = yield* tutoring
      yield* TestClock.adjust("90 seconds")
      const now = yield* DateTime.now
      yield* stage.showBeat(beat(session, 10))
      const { beats } = yield* stage.courseStage({ courseId: ALGEBRA })
      expect(Option.map(Option.fromNullishOr(beats[0]), ({ createdAt }) => createdAt)).toEqual(Option.some(now))
    }).pipe(Effect.provide(TestStage))
  )
})
