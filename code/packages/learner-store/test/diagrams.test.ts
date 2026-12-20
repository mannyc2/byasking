import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, DiagramId, SessionHandle, SkillId, TokenId } from "@tutor/domain"
import { CurrentPrincipal } from "@tutor/core"
import { DiagramStore, type ShowDiagramInput } from "@tutor/core/ports/DiagramStore"
import type { DiagramBody } from "@tutor/diagram/types"
import type { LiveAttachment } from "../src/index.ts"
import { DiagramsRepo } from "../src/repos/diagrams.ts"
import { EventJournal } from "../src/repos/events.ts"
import {
  ALGEBRA,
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

const Diagrams = DiagramsRepo.layer.pipe(Layer.provideMerge(TestLearner))

const body = (title = "Solving for x"): DiagramBody => ({
  version: 3,
  type: "flowchart",
  title,
  model: {
    title,
    nodes: [
      { id: "a", label: "2x = 6" },
      { id: "b", label: "x = 3" }
    ],
    edges: [{ from: "a", to: "b" }]
  },
  outline: [{ text: `${title}: 2x = 6; x = 3.`, depth: 0 }]
})

/** A learner enrolled in algebra with a session open on it. */
const tutoring = Effect.gen(function* () {
  yield* execute(1, enroll())
  return yield* openSession(2)
})

const showing = (n: number, session: ShowDiagramInput["sessionId"], over: Partial<ShowDiagramInput> = {}) =>
  DiagramsRepo.use((repo) =>
    repo.show(principal, {
      eventId: key(n),
      sessionId: session,
      courseId: ALGEBRA,
      skillId: VARS,
      body: body(),
      ...over
    })
  )

const following = (courseId: CourseId | null): LiveAttachment => ({
  learnerId: LEARNER,
  tokenId: TokenId.make("tok_a"),
  courseId
})

const eventTags = EventJournal.use((journal) => journal.readAll).pipe(
  Effect.orDie,
  Effect.map((records) => records.map((r) => r.event._tag))
)

describe("DiagramsRepo.show", () => {
  it.effect("stores revision 1 with its event, and tells the course's sockets once", () =>
    Effect.gen(function* () {
      const algebra = fakeSocket(following(ALGEBRA))
      const geometry = fakeSocket(following(CourseId.make("geometry")))
      const session = yield* tutoring
      yield* Recorded.use((r) => Ref.set(r.sockets, [algebra, geometry]))
      const shown = yield* showing(10, session)
      const diagramId = DiagramId.make(`dgm_${key(10)}`)
      expect(shown).toMatchObject({ diagramId, courseId: ALGEBRA, skillId: VARS, revision: 1, body: body() })
      expect(yield* query("SELECT diagram_id, course_id, skill_id, revision FROM diagrams")).toEqual([
        { diagram_id: diagramId, course_id: "algebra", skill_id: "vars", revision: 1 }
      ])
      expect(yield* eventTags).toEqual(["Enrolled", "SessionStarted", "DiagramShown"])
      expect(receivedBy(algebra)).toEqual([{ _tag: "DiagramChanged", diagramId, courseId: "algebra", revision: 1 }])
      expect(receivedBy(geometry)).toEqual([])

      // A retry answers as the first call did, and nobody hears of it twice.
      expect(yield* showing(10, session)).toEqual(shown)
      expect(receivedBy(algebra)).toHaveLength(1)
      expect(yield* eventTags).toHaveLength(3)
      const reused = yield* Effect.flip(showing(10, session, { skillId: EQS }))
      expect(reused).toMatchObject({ _tag: "WriteRefused", reason: { _tag: "IdempotencyConflict" } })
    }).pipe(Effect.provide(Diagrams))
  )

  it.effect("refuses an unknown course or skill, and a session that isn't open", () =>
    Effect.gen(function* () {
      const session = yield* tutoring
      const refused = (n: number, over: Partial<ShowDiagramInput>) =>
        Effect.map(Effect.flip(showing(n, session, over)), (e) => e._tag)
      expect(yield* refused(10, { courseId: CourseId.make("geometry") })).toBe("UnknownCourse")
      expect(yield* refused(11, { skillId: SkillId.make("nope") })).toBe("UnknownSkill")
      expect(yield* refused(12, { sessionId: SessionHandle.make(`s_${key(99)}`) })).toBe("SessionClosed")
      yield* TestClock.adjust(Duration.hours(3))
      expect(yield* refused(13, {})).toBe("SessionClosed")
      expect(yield* query("SELECT diagram_id FROM diagrams")).toEqual([])
      expect(yield* eventTags).toEqual(["Enrolled", "SessionStarted"])
    }).pipe(Effect.provide(Diagrams))
  )
})

describe("DiagramsRepo.patch", () => {
  it.effect("moves a diagram one revision on, and refuses a patch made against an older one", () =>
    Effect.gen(function* () {
      const socket = fakeSocket(following(null))
      const session = yield* tutoring
      yield* Recorded.use((r) => Ref.set(r.sockets, [socket]))
      const { diagramId } = yield* showing(10, session)
      yield* TestClock.adjust(Duration.seconds(5))
      const patch = (n: number, expectedRevision: number, title: string) =>
        DiagramsRepo.use((repo) =>
          repo.patch(principal, { eventId: key(n), sessionId: session, diagramId, expectedRevision, body: body(title) })
        )
      const patched = yield* patch(11, 1, "Solving 2x = 6")
      expect(patched).toMatchObject({ diagramId, revision: 2, body: { title: "Solving 2x = 6" } })
      expect(DateTime.toEpochMillis(patched.updatedAt)).toBe(5000)
      const stored = yield* DiagramsRepo.use((repo) => repo.get(diagramId))
      expect(Option.getOrThrow(stored)).toEqual(patched)

      const stale = yield* Effect.flip(patch(12, 1, "Too late"))
      expect(stale).toMatchObject({ _tag: "StaleDiagramRevision", diagramId, expected: 1, current: 2 })
      expect(yield* eventTags).toEqual(["Enrolled", "SessionStarted", "DiagramShown", "DiagramPatched"])
      expect(receivedBy(socket)).toMatchObject([{ revision: 1 }, { revision: 2 }])

      const unknown = yield* Effect.flip(
        DiagramsRepo.use((repo) =>
          repo.patch(principal, {
            eventId: key(13),
            sessionId: session,
            diagramId: DiagramId.make("dgm_none"),
            expectedRevision: 1,
            body: body()
          })
        )
      )
      expect(unknown._tag).toBe("UnknownDiagram")
    }).pipe(Effect.provide(Diagrams))
  )
})

describe("DiagramsRepo.recordAction", () => {
  it.effect("records the parts a learner picked on a revision they saw, as the event record_check can cite", () =>
    Effect.gen(function* () {
      const session = yield* tutoring
      const { diagramId } = yield* showing(10, session)
      const record = (n: number, revision: number, picked: ReadonlyArray<string>) =>
        DiagramsRepo.use((repo) =>
          repo.recordAction(principal, { eventId: key(n), sessionId: session, diagramId, revision, picked })
        )
      const recorded = yield* record(11, 1, [" nodes/a", "nodes/a", "edges/a->b"])
      expect(recorded).toMatchObject({ eventId: key(11), diagramId, revision: 1, picked: ["nodes/a", "edges/a->b"] })
      expect((yield* Effect.flip(record(12, 2, ["nodes/a"])))._tag).toBe("InvalidBoardAction")
      expect((yield* Effect.flip(record(13, 1, [])))._tag).toBe("InvalidBoardAction")
      expect(yield* eventTags).toEqual(["Enrolled", "SessionStarted", "DiagramShown", "BoardActionRecorded"])
      expect(yield* query("SELECT revision FROM diagrams")).toEqual([{ revision: 1 }])
    }).pipe(Effect.provide(Diagrams))
  )
})

describe("DiagramsRepo.listForCourse", () => {
  it.effect("lists a course's diagrams newest first, or one skill's", () =>
    Effect.gen(function* () {
      const session = yield* tutoring
      const first = yield* showing(10, session)
      yield* TestClock.adjust(Duration.seconds(1))
      const second = yield* showing(11, session, { skillId: EQS })
      yield* TestClock.adjust(Duration.seconds(1))
      yield* DiagramsRepo.use((repo) =>
        repo.patch(principal, {
          eventId: key(12),
          sessionId: session,
          diagramId: first.diagramId,
          expectedRevision: 1,
          body: body("Again")
        })
      )
      const ids = (skillId?: SkillId) =>
        DiagramsRepo.use((repo) => repo.listForCourse(ALGEBRA, skillId)).pipe(
          Effect.map((all) => all.map((d) => d.diagramId))
        )
      expect(yield* ids()).toEqual([first.diagramId, second.diagramId])
      expect(yield* ids(EQS)).toEqual([second.diagramId])
      expect(yield* DiagramsRepo.use((repo) => repo.listForCourse(CourseId.make("geometry")))).toEqual([])
    }).pipe(Effect.provide(Diagrams))
  )
})

describe("DiagramsRepo.asDiagramStore", () => {
  it.effect("is the caller's DiagramStore", () =>
    Effect.gen(function* () {
      const session = yield* tutoring
      const store = yield* Effect.service(DiagramStore)
      const shown = yield* store.show({
        eventId: key(10),
        sessionId: session,
        courseId: ALGEBRA,
        skillId: VARS,
        body: body()
      })
      expect(Option.getOrThrow(yield* store.get(shown.diagramId)).revision).toBe(1)
      expect(Option.isNone(yield* store.get(DiagramId.make("dgm_none")))).toBe(true)
    }).pipe(
      Effect.provide(
        DiagramsRepo.asDiagramStore.pipe(
          Layer.provideMerge(Diagrams),
          Layer.provide(Layer.succeed(CurrentPrincipal, principal))
        )
      )
    )
  )
})
