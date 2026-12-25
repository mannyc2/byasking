import { describe, expect } from "@effect/vitest"
import { Effect, Option, Ref, Schema } from "effect"
import { CourseVersion, Level, type SessionHandle, SkillId } from "@tutor/domain"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import type { DiagramBody } from "@tutor/diagram/types"
import { learnerClient, LearnerObject, learnerPorts, LearnerTx, type WireResult } from "../src/index.ts"
import {
  ALGEBRA,
  client,
  endSession,
  enroll,
  EQS,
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
import { testOver } from "../../domain/test/effectTest.ts"

const throughJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

/** The board's ports as the Worker has them: over the object, through JSON both ways, as over a stub. */
const ports = Effect.map(LearnerObject, (object) => {
  const board = learnerClient((method, wire) =>
    Effect.map(object.call(method, throughJson(wire)), (result): WireResult => JSON.parse(JSON.stringify(result)))
  )
  const { own } = learnerPorts(board, principal)
  return { stage: own, diagrams: own, skillMaps: own }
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
  yield* enroll(1)
  const session = yield* openSession(2)
  const page = fakeSocket({ learnerId: LEARNER, tokenId: principal.tokenId, courseId: ALGEBRA })
  const recorded = yield* Recorded
  yield* Ref.set(recorded.sockets, [page])
  yield* Ref.set(recorded.alarm, Option.none())
  return { session, page, recorded, ...(yield* ports) }
})

const rowsIn = (table: string) =>
  Effect.map(query<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE course_id = '${ALGEBRA}'`), (r) => r[0]?.n)

const test = testOver(TestLearner)

describe("the board, over the learner's object", () => {
  test("puts beats on the stage, tells the open page, and re-arms the alarm", function* () {
    const { page, recorded, session, stage } = yield* tutoring
    const shown = yield* stage.showBeat(beat(session, 3))
    expect(shown).toMatchObject({ seq: 1, courseId: ALGEBRA, title: "Beat 3" })
    expect(yield* stage.listBeats({ sessionId: session })).toHaveLength(1)
    expect(receivedBy(page)).toContainEqual(expect.objectContaining({ _tag: "DiagramChanged", courseId: ALGEBRA }))
    expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
    expect(yield* stage.readAnswer({ sessionId: session })).toMatchObject({ beatId: shown.beatId, answered: false })
    expect(yield* stage.courseStage({ courseId: ALGEBRA })).toMatchObject({ sessionId: session, beats: [shown] })
  })

  test("shows and patches diagrams, re-arming after each write", function* () {
    const { diagrams, recorded, session } = yield* tutoring
    const shown = yield* diagrams.showDiagram({
      eventId: key(3),
      sessionId: session,
      courseId: ALGEBRA,
      skillId: VARS,
      body
    })
    expect(shown).toMatchObject({ courseId: ALGEBRA, skillId: VARS, revision: 1 })
    expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
    yield* Ref.set(recorded.alarm, Option.none())
    const patched = yield* diagrams.patchDiagram({
      eventId: key(4),
      sessionId: session,
      diagramId: shown.diagramId,
      expectedRevision: 1,
      body: { ...body, title: "Solving 2x = 6" }
    })
    expect(patched.revision).toBe(2)
    expect(Option.isSome(yield* Ref.get(recorded.alarm))).toBe(true)
    expect(yield* diagrams.getDiagram({ diagramId: shown.diagramId })).toEqual(Option.some(patched))
    expect(yield* diagrams.listDiagrams({ courseId: ALGEBRA })).toEqual([patched])
    expect(yield* diagrams.listDiagrams({ courseId: ALGEBRA, skillId: EQS })).toEqual([])
  })

  test("exports every beat, answer, own node and steer, of closed sessions too", function* () {
    const { session, stage } = yield* tutoring
    const answered = Effect.fnUntraced(function* (sessionId: SessionHandle, n: number) {
      const { beatId } = yield* stage.showBeat(beat(sessionId, n))
      return yield* stage.submitAnswer({ eventId: key(n + 1), sessionId, beatId, text: `Answer ${n}` })
    })
    const first = [yield* answered(session, 10), yield* answered(session, 20)]
    yield* stage.steerSession({ sessionId: session, signal: "harder" })
    const steer = yield* stage.steerSession({ sessionId: session, signal: "easier" })
    yield* endSession(3, session)
    const next = yield* answered(yield* openSession(4), 30)

    const { answers, beats, ownNodes, steers } = yield* stage.exportStage
    const all = [...first, next]
    expect(beats.map(({ title }) => title).sort()).toEqual(["Beat 10", "Beat 20", "Beat 30"])
    expect(answers).toEqual(all.map(({ answer }) => answer))
    expect(ownNodes).toEqual(all.flatMap(({ ownNode }) => ownNode ?? []))
    expect(steers).toEqual([steer])
  })

  test("forgets a deleted course's stage and diagrams with it", function* () {
    const { diagrams, session, stage } = yield* tutoring
    const shown = yield* stage.showBeat(beat(session, 3))
    yield* stage.steerSession({ sessionId: session, signal: "easier" })
    yield* stage.submitAnswer({
      eventId: key(4),
      sessionId: session,
      beatId: shown.beatId,
      text: "I grant it."
    })
    yield* diagrams.showDiagram({ eventId: key(5), sessionId: session, courseId: ALGEBRA, skillId: VARS, body })
    const tables = ["stage_beats", "stage_answers", "stage_steers", "diagrams"]
    expect(yield* Effect.forEach(tables, rowsIn)).toEqual([1, 1, 1, 1])
    yield* client.deleteCourse({ principal, input: { eventId: key(6), courseId: ALGEBRA } })
    expect(yield* Effect.forEach(tables, rowsIn)).toEqual([0, 0, 0, 0])
    expect(yield* stage.exportStage).toEqual({ beats: [], answers: [], ownNodes: [], steers: [] })
  })
})

describe("edit_skill_map, over the learner's object", () => {
  const counts = Effect.map(
    query<{ enrolment_count: number; skill_count: number }>("SELECT enrolment_count, skill_count FROM learner"),
    (rows) => rows[0]
  )
  const skillsOf = Effect.map(client.getCourse({ principal, input: { courseId: ALGEBRA } }), (course) =>
    course.skills.map(({ level, name, prerequisites, skillId }) => ({ skillId, name, level, prerequisites }))
  )

  test("renames, splits and reorders the learner's copy, keeping their standing", function* () {
    const { skillMaps: maps } = yield* ports
    yield* client.createCourse({
      principal,
      input: {
        eventId: key(1),
        courseId: ALGEBRA,
        title: "Algebra",
        skills: [
          { id: VARS, name: "Variables", prerequisites: [] },
          { id: EQS, name: "Equations", prerequisites: [VARS], placement: Level.make(2) }
        ]
      }
    })
    const v1 = CourseVersion.make(1)
    const renamed = yield* maps.editSkillMap({
      eventId: key(2),
      courseId: ALGEBRA,
      expectedVersion: v1,
      edit: { _tag: "RenameSkill", skillId: VARS, name: "Unknowns" }
    })
    expect(renamed.version).toBe(2)
    const [linear, quadratic] = [SkillId.make("linear"), SkillId.make("quadratic")]
    const split = yield* maps.editSkillMap({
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
    // The split skill's row goes with it, so no reminder counts a skill the map no longer has.
    const rows = query<{ id: string }>("SELECT skill_id AS id FROM skill_state ORDER BY id")
    expect((yield* rows).map((r) => r.id)).toEqual([linear, quadratic, VARS])
    // An edited map enrols nobody in anything new: only the skills the split made count.
    expect(yield* counts).toEqual({ enrolment_count: 1, skill_count: 4 })
    // A deploy that rebuilds the tables from the log lands on the same map.
    yield* LearnerTx.use((tx) => tx.rebuild)
    expect((yield* skillsOf).map((s) => s.name)).toEqual(["Unknowns", "Linear equations", "Quadratics"])
  })

  test("answers a retry as before, and refuses an edit to a map that has moved on", function* () {
    const { skillMaps: maps } = yield* ports
    yield* enroll(1)
    const edit = {
      eventId: key(2),
      courseId: ALGEBRA,
      expectedVersion: CourseVersion.make(1),
      edit: { _tag: "RenameSkill", skillId: VARS, name: "Unknowns" }
    } as const
    const first = yield* maps.editSkillMap(edit)
    expect(yield* maps.editSkillMap(edit)).toEqual(first)
    const stale = yield* Effect.flip(maps.editSkillMap({ ...edit, eventId: key(3), edit: { ...edit.edit, name: "X" } }))
    expect(stale).toMatchObject({ _tag: "VersionConflict", currentVersion: 2 })
    const unknown = yield* Effect.flip(
      maps.editSkillMap({
        ...edit,
        eventId: key(4),
        expectedVersion: first.version,
        edit: { ...edit.edit, skillId: SkillId.make("nope") }
      })
    )
    expect(unknown).toMatchObject({ _tag: "UnknownSkill" })
  })
})
