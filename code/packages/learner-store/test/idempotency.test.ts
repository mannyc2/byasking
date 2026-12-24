import { describe, expect } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { CourseVersion, HintCount, Level } from "@tutor/domain"
import type { DiagramBody } from "@tutor/diagram/types"
import { ALGEBRA, client, enroll, EQS, key, principal, query, TestLearner, VARS } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const test = testOver(TestLearner)

describe("a reused key", () => {
  test("is still refused once its answer has left the window", function* () {
    yield* enroll(1)
    yield* TestClock.adjust(Duration.hours(25))
    expect(yield* Effect.flip(enroll(1))).toMatchObject({
      _tag: "WriteRefused",
      reason: { _tag: "IdempotencyConflict", key: key(1) }
    })
  })
})

describe("the arguments hash", () => {
  test("stays the same for every write, so a retry sent before a deploy is still a retry after it", function* () {
    const body: DiagramBody = {
      version: 3,
      type: "flowchart",
      title: "Solving for x",
      model: { title: "Solving for x", nodes: [{ id: "a", label: "2x = 6" }], edges: [] },
      outline: [{ text: "Solving for x: 2x = 6.", depth: 0 }]
    }
    yield* client.createCourse({
      principal,
      input: {
        eventId: key(1),
        courseId: ALGEBRA,
        title: "Algebra",
        skills: [
          { id: VARS, name: "Variables", prerequisites: [], placement: Level.make(1) },
          { id: EQS, name: "Equations", prerequisites: [VARS] }
        ]
      }
    })
    const { sessionId } = yield* client.startSession({ principal, input: { eventId: key(2), courseId: ALGEBRA } })
    yield* client.recordCheck({
      principal,
      input: {
        eventId: key(3),
        sessionId,
        skillId: VARS,
        kind: "practice",
        outcome: "wrong",
        prompted: false,
        hintCount: HintCount.make(1),
        targetLevel: Level.make(1),
        confidence: "high",
        timeZone: "Europe/Paris",
        misconceptions: ["sign_error"]
      },
      grade: { outcome: "wrong", grader: { _tag: "Agent" } }
    })
    yield* client.correctGrade({
      principal,
      input: { eventId: key(4), checkId: key(3), outcome: "correct", reason: "My answer was right" }
    })
    yield* client.voidCheck({ principal, input: { eventId: key(5), checkId: key(4) } })
    yield* client.requestLevelChange({
      principal,
      input: { eventId: key(6), sessionId, skillId: VARS, expectedLevel: Level.make(1), to: Level.make(0) }
    })
    const { diagramId } = yield* client.showDiagram({
      principal,
      input: { eventId: key(7), sessionId, courseId: ALGEBRA, skillId: VARS, body }
    })
    yield* client.patchDiagram({
      principal,
      input: { eventId: key(8), sessionId, diagramId, expectedRevision: 1, body: { ...body, title: "Again" } }
    })
    yield* client.recordBoardAction({
      principal,
      input: { eventId: key(9), sessionId, diagramId, revision: 2, picked: ["nodes/a"] }
    })
    yield* client.editSkillMap({
      principal,
      input: {
        eventId: key(10),
        courseId: ALGEBRA,
        expectedVersion: CourseVersion.make(1),
        edit: { _tag: "RenameSkill", skillId: VARS, name: "Unknowns" }
      }
    })
    yield* client.startImportJob({
      principal,
      request: { _tag: "ImportSession", eventId: key(11), courseId: ALGEBRA, externalSessionId: "conv-1" }
    })
    yield* client.endSession({
      principal,
      input: { eventId: key(12), sessionId, focusNext: EQS, nextStep: "Solve one for x" }
    })
    yield* client.deleteCourse({ principal, input: { eventId: key(13), courseId: ALGEBRA } })

    const rows = yield* query<{ tool: string; args_hash: string }>(
      "SELECT tool, args_hash FROM idempotency ORDER BY key"
    )
    expect(Object.fromEntries(rows.map((row) => [row.tool, row.args_hash]))).toEqual({
      create_course: "5494c2b76f713fa84f8f8cf6073c66c448a54e8c3f43a46b4ec9e0cad09fa218",
      start_session: "eb9dd72b9666e3d08b3da5aa208e91b069788bad945acc7a4434d023947175d7",
      record_check: "7f7bab3dba2e50540547d369168c238d62018f335d6d71e8a318631bad3305e6",
      correct_grade: "da62d50008ee87685155113bd143f1b3464c1cd94c1580b5193236ea301d3b18",
      void_check: "f488dbadf601f4d1beec96333c34007a17f7f8412402efcb17ed98c8e4d6991f",
      request_level_change: "41490eeccc5e6b6b72e993bf082ff49612cdc3f05462006ac8654e28f3d1a7a3",
      show_diagram: "b3f52806d0f78ca96abaab4913d04b25a9926acebfd83d81cf7de71748c5619c",
      patch_diagram: "1bc9be43fa36b14a7177a77721e35f1172edd68f034aa7d1db5cc2ce74e8a854",
      record_board_action: "372cb4b80db887b0c9c540096a24ab34fb089d709984e28fe2e087c404aedf65",
      edit_skill_map: "201fd9cc125b09cbc1b3fe3b5295d176b35f94a365de7709a8c7da3a34671ca4",
      start_import_job: "2c6c46ec7498e0f4b00d4da2093559f9683d8423c8e711903155f751891a6dfe",
      end_session: "211f8bce1f984527a8f176454480bcf9a98e3a18a2424ad8ae55cb46430f6c19",
      delete_course: "932d1e0d3ab53b3f6f6fa4c77f97339a665f3d9d8150603fb9938c5ddb7f8f2d"
    })
  })
})
