import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer } from "effect"
import {
  apiContracts,
  createCourse,
  Courses,
  Imports,
  importSession,
  submitImport,
  toolContracts,
  TranscriptStore
} from "../src/index.ts"
import { CourseId, SkillId, TurnId, UnknownCourse } from "@tutor/domain"
import { AppServices, course, everything, requestServices, uuid } from "./world.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const test = testOver(
  Layer.mergeAll(Imports, Courses).pipe(
    Layer.provideMerge(requestServices(everything)),
    Layer.provideMerge(AppServices)
  )
)

const logic = createCourse.use((create) =>
  create({
    eventId: uuid(1),
    courseId: course,
    title: "Logic",
    skills: [{ id: SkillId.make("tables"), name: "Truth tables", prerequisites: [] }]
  })
)
const turnsOf = (externalSessionId: string) => TranscriptStore.use((store) => store.listTurns(externalSessionId))

describe("importing a past conversation", () => {
  it("is offered nowhere until something processes the job it starts", () => {
    const offered = [...toolContracts, ...Object.values(apiContracts).flat()].map((c): string => c.contractName)
    for (const { contractName } of [importSession, submitImport]) expect(offered).not.toContain(contractName)
  })

  test("starts a job from a transcript the server has", function* () {
    yield* logic
    const started = yield* importSession.use((run) =>
      run({ eventId: uuid(7), courseId: course, externalSessionId: "chat-1" })
    )
    expect(started).toMatchObject({ jobId: `job_${uuid(7)}`, kind: "ImportSession", status: "working" })
    expect(importSession.spec.mcp.toModelOutput?.(started)).toMatchObject([
      { text: `Job ${started.jobId} is working. Call get_job later; there is no need to wait for it.` }
    ])
  })

  test("stores the transcript sent with it once, and none of it for a course that isn't there", function* () {
    const occurredAt = DateTime.makeUnsafe("2026-12-19T10:00:00.000Z")
    const turns = [{ turnId: TurnId.make("t1"), role: "learner", text: "It's <b>false</b>", occurredAt }] as const
    const submit = (n: number, courseId: CourseId) =>
      submitImport.use((run) =>
        run({ eventId: uuid(n), courseId, externalSessionId: "chat-1", source: "claude-code-hook", turns })
      )
    const nope = CourseId.make("nope")
    expect(yield* Effect.flip(submit(20, nope))).toEqual(new UnknownCourse({ courseId: nope }))
    expect(yield* turnsOf("chat-1")).toEqual([])
    yield* logic
    expect(yield* submit(21, course)).toMatchObject({ kind: "ImportSession", status: "working" })
    yield* submit(22, course)
    expect(yield* turnsOf("chat-1")).toHaveLength(1)
  })
})
