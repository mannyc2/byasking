import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Ref, Schema } from "effect"
import { CourseVersion, Level, type SessionHandle, SkillId } from "@tutor/domain"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import type { DiagramBody } from "@tutor/diagram/types"
import { boardClient, boardPorts, LearnerObject, LearnerTx, type WireResult } from "../src/index.ts"
import {
  ALGEBRA,
  client,
  enroll,
  EQS,
  execute,
  fakeSocket,
  key,
  LEARNER,
  openSession,
  principal,
  query,
  receivedBy,
  Recorded,
  TestLearner,
  VARS
} from "./support.ts"

const throughJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

/** The board's ports as the Worker has them: over the object, through JSON both ways, as over a stub. */
const ports = Effect.map(LearnerObject, (object) => {
  const board = boardClient((method, wire) =>
    Effect.map(object.call(method, throughJson(wire)), (result): WireResult => JSON.parse(JSON.stringify(result)))
  )
  return { board, ...boardPorts(board, principal) }
})

const part = (id: string) => ({ id, text: `Text of ${id}`, madeBy: "source" })
const beat = (sessionId: SessionHandle, n: number) =>
  Schema.decodeUnknownSync(ShowBeat)({
    eventId: key(n),
    sessionId,
    skillId: "vars",
    title: `Beat ${n}`,
    scene: {
      _tag: "ArgumentMap",
      label: "An argument",
      layout: "converging",
      premises: [part("p1")],
      conclusion: part("c")
    },
    captions: [{ text: "One premise leads to it." }],
    ask: { _tag: "Stage", says: { text: "Do you grant it?" } }
  })
const body: DiagramBody = {
  version: 3,
  type: "flowchart",
  title: "Solving for x",
  model: {
    title: "Solving for x",
    nodes: [
      { id: "a", label: "2x = 6" },
      { id: "b", label: "x = 3" }
    ],
    edges: [{ from: "a", to: "b" }]
  },
  outline: [{ text: "Solving for x: 2x = 6; x = 3.", depth: 0 }]
}

/** A learner in algebra with a session open, a page following it, and the alarm cleared. */
const tutoring = Effect.gen(function* () {
  yield* execute(1, enroll())
  const session = yield* openSession(2)
  const page = fakeSocket({ learnerId: LEARNER, tokenId: principal.tokenId, courseId: ALGEBRA })
  const recorded = yield* Recorded
  yield* Ref.set(recorded.sockets, [page])
  yield* Ref.set(recorded.alarm, Option.none())
  return { session, page, recorded, ...(yield* ports) }
})

const rowsIn = (table: string) =>
  Effect.map(query<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE course_id = '${ALGEBRA}'`), (r) => r[0]?.n)

describe("the board, over the learner's object", () => {
  it.effect("puts beats on the stage, tells the open page, and re-arms the alarm", () =>
    Effect.gen(function* () {
      const { page, recorded, session, stage } = yield* tutoring
      const shown = yield* stage.showBeat(beat(session, 3))
      expect(shown).toMatchObject({ seq: 1, courseId: ALGEBRA, title: "Beat 3" })
      expect(yield* stage.listBeats({ sessionId: session })).toHaveLength(1)
      expect(receivedBy(page)).toContainEqual(expect.objectContaining({ _tag: "DiagramChanged", courseId: ALGEBRA }))
      expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
      expect(yield* stage.readAnswer({ sessionId: session })).toMatchObject({ beatId: shown.beatId, answered: false })
      expect(yield* stage.courseStage({ courseId: ALGEBRA })).toMatchObject({ sessionId: session, beats: [shown] })
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("shows and patches diagrams, re-arming after each write", () =>
    Effect.gen(function* () {
      const { diagrams, recorded, session } = yield* tutoring
      const shown = yield* diagrams.show({
        eventId: key(3),
        sessionId: session,
        courseId: ALGEBRA,
        skillId: VARS,
        body
      })
      expect(shown).toMatchObject({ courseId: ALGEBRA, skillId: VARS, revision: 1 })
      expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
      yield* Ref.set(recorded.alarm, Option.none())
      const patched = yield* diagrams.patch({
        eventId: key(4),
        sessionId: session,
        diagramId: shown.diagramId,
        expectedRevision: 1,
        body: { ...body, title: "Solving 2x = 6" }
      })
      expect(patched.revision).toBe(2)
      expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
      expect(yield* diagrams.get(shown.diagramId)).toEqual(Option.some(patched))
      expect(yield* diagrams.listForCourse(ALGEBRA)).toEqual([patched])
      expect(yield* diagrams.listForCourse(ALGEBRA, EQS)).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("exports every stage row and diagram the learner has", () =>
    Effect.gen(function* () {
      const { board, diagrams, session, stage } = yield* tutoring
      const shown = yield* stage.showBeat(beat(session, 3))
      yield* stage.submitAnswer({
        eventId: key(4),
        sessionId: session,
        beatId: shown.beatId,
        text: "I grant it."
      })
      yield* diagrams.show({ eventId: key(5), sessionId: session, courseId: ALGEBRA, skillId: VARS, body })
      const exported = yield* board.exportBoard({})
      expect(exported.beats.map((b) => b.beatId)).toEqual([shown.beatId])
      expect(exported.answers).toHaveLength(1)
      expect(exported.diagrams).toHaveLength(1)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("forgets a deleted course's stage and diagrams with it", () =>
    Effect.gen(function* () {
      const { board, diagrams, session, stage } = yield* tutoring
      const shown = yield* stage.showBeat(beat(session, 3))
      yield* stage.steerSession({ sessionId: session, signal: "easier" })
      yield* stage.submitAnswer({
        eventId: key(4),
        sessionId: session,
        beatId: shown.beatId,
        text: "I grant it."
      })
      yield* diagrams.show({ eventId: key(5), sessionId: session, courseId: ALGEBRA, skillId: VARS, body })
      const tables = ["stage_beats", "stage_answers", "stage_steers", "diagrams"]
      expect(yield* Effect.forEach(tables, rowsIn)).toEqual([1, 1, 1, 1])
      yield* client.deleteCourse({ principal, input: { eventId: key(6), courseId: ALGEBRA } })
      expect(yield* Effect.forEach(tables, rowsIn)).toEqual([0, 0, 0, 0])
      expect((yield* board.exportBoard({})).beats).toEqual([])
    }).pipe(Effect.provide(TestLearner))
  )
})

describe("edit_skill_map, over the learner's object", () => {
  const counts = Effect.map(
    query<{ enrolment_count: number; skill_count: number }>("SELECT enrolment_count, skill_count FROM learner"),
    (rows) => rows[0]
  )
  const skillsOf = Effect.map(client.getCourse({ principal, input: { courseId: ALGEBRA } }), (course) =>
    course.skills.map(({ level, name, prerequisites, skillId }) => ({ skillId, name, level, prerequisites }))
  )

  it.effect("renames, splits and reorders the learner's copy, keeping their standing", () =>
    Effect.gen(function* () {
      const { skillMaps: maps } = yield* ports
      yield* execute(1, {
        _tag: "Enroll",
        courseId: ALGEBRA,
        title: "Algebra",
        skills: [
          { id: VARS, name: "Variables", prerequisites: [] },
          { id: EQS, name: "Equations", prerequisites: [VARS] }
        ],
        placements: [{ skillId: EQS, level: Level.make(2) }]
      })
      const v1 = CourseVersion.make(1)
      const renamed = yield* maps.edit({
        eventId: key(2),
        courseId: ALGEBRA,
        expectedVersion: v1,
        edit: { _tag: "RenameSkill", skillId: VARS, name: "Unknowns" }
      })
      expect(renamed.version).toBe(2)
      const [linear, quadratic] = [SkillId.make("linear"), SkillId.make("quadratic")]
      const split = yield* maps.edit({
        eventId: key(3),
        courseId: ALGEBRA,
        expectedVersion: renamed.version,
        edit: {
          _tag: "SplitSkill",
          skillId: EQS,
          into: [
            { id: linear, name: "Linear equations" },
            { id: quadratic, name: "Quadratics" }
          ]
        }
      })
      expect(split.skills.map((s) => s.id)).toEqual([VARS, linear, quadratic])
      expect(yield* skillsOf).toEqual([
        { skillId: VARS, name: "Unknowns", level: 0, prerequisites: [] },
        { skillId: linear, name: "Linear equations", level: 2, prerequisites: [VARS] },
        { skillId: quadratic, name: "Quadratics", level: 2, prerequisites: [VARS] }
      ])
      // An edited map enrols nobody in anything new: only the skills the split made count.
      expect(yield* counts).toEqual({ enrolment_count: 1, skill_count: 4 })
      // A deploy that rebuilds the tables from the log lands on the same map.
      yield* LearnerTx.use((tx) => tx.rebuild)
      expect((yield* skillsOf).map((s) => s.name)).toEqual(["Unknowns", "Linear equations", "Quadratics"])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("answers a retry as before, and refuses an edit to a map that has moved on", () =>
    Effect.gen(function* () {
      const { skillMaps: maps } = yield* ports
      yield* execute(1, enroll())
      const edit = {
        eventId: key(2),
        courseId: ALGEBRA,
        expectedVersion: CourseVersion.make(1),
        edit: { _tag: "RenameSkill", skillId: VARS, name: "Unknowns" }
      } as const
      const first = yield* maps.edit(edit)
      expect(yield* maps.edit(edit)).toEqual(first)
      const stale = yield* Effect.flip(maps.edit({ ...edit, eventId: key(3), edit: { ...edit.edit, name: "X" } }))
      expect(stale).toMatchObject({ _tag: "VersionConflict", currentVersion: 2 })
      const unknown = yield* Effect.flip(
        maps.edit({
          ...edit,
          eventId: key(4),
          expectedVersion: first.version,
          edit: { ...edit.edit, skillId: SkillId.make("nope") }
        })
      )
      expect(unknown).toMatchObject({ _tag: "UnknownSkill" })
    }).pipe(Effect.provide(TestLearner))
  )
})
