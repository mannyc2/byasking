import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, DateTime, ErrorReporter, HashMap, Result, Schema } from "effect"
import {
  decidePatchDiagram,
  decideRecordBoardAction,
  decideShowDiagram,
  type ShowDiagram
} from "../src/deciders/diagram.ts"
import {
  DiagramRecordSummary,
  DiagramRejected,
  diagramIdFor,
  InvalidBoardAction,
  MAX_DIAGRAM_REVISIONS,
  MAX_DIAGRAMS_PER_COURSE,
  MAX_PICKED_PARTS,
  StaleDiagramRevision,
  UnknownDiagram
} from "../src/diagram.ts"
import { CourseId, DiagramId, project, SessionHandle, SkillId, TutorEvent } from "../src/index.ts"
import { a, course, enrolled, failureOf, log, rules, session, started, stateOf, uuid } from "./fixtures.ts"

const ready = stateOf([enrolled, started])
const diagramId = diagramIdFor(uuid(10))
const show = (over: Partial<ShowDiagram> = {}): ShowDiagram => ({
  diagramId,
  session,
  courseId: course,
  skillId: a,
  shownInCourse: 0,
  ...over
})
const stored = (over: Partial<DiagramRecordSummary> = {}): DiagramRecordSummary => ({
  diagramId,
  courseId: course,
  skillId: a,
  revision: 3,
  updatedAt: DateTime.makeUnsafe(0),
  ...over
})

describe("diagram ids", () => {
  it("are made from the showing write's eventId, so a retry names the same diagram", () => {
    expect(diagramIdFor(uuid(10))).toBe(`dgm_${uuid(10)}`)
    expect(Schema.is(DiagramId)(diagramIdFor(uuid(10)))).toBe(true)
  })

  it("keep their metadata as JSON a store can hold", () => {
    const encoded = Schema.encodeSync(DiagramRecordSummary)(stored())
    expect(encoded.updatedAt).toBe("1970-01-01T00:00:00.000Z")
    expect(Schema.decodeSync(DiagramRecordSummary)(encoded)).toEqual(stored())
  })
})

describe("decideShowDiagram", () => {
  it("shows a new diagram at revision 1, for the course's skill, in its session", () => {
    expect(Result.getOrThrow(decideShowDiagram(ready, show()))).toEqual([
      { _tag: "DiagramShown", diagramId, revision: 1, session, courseId: course, skillId: a }
    ])
  })

  it("refuses a course the learner isn't enrolled in, before anything else", () => {
    const error = failureOf(decideShowDiagram(ready, show({ courseId: CourseId.make("other") })))
    expect(error._tag).toBe("UnknownCourse")
  })

  it("refuses a skill the course doesn't have", () => {
    const error = failureOf(decideShowDiagram(ready, show({ skillId: SkillId.make("nope") })))
    expect(error).toMatchObject({ _tag: "UnknownSkill", skillId: "nope" })
  })

  it("refuses a session that isn't open, or is tutoring another course", () => {
    expect(failureOf(decideShowDiagram(stateOf([enrolled]), show()))._tag).toBe("SessionClosed")
    const other = { ...enrolled, courseId: CourseId.make("rhetoric") } as const
    const elsewhere = stateOf([enrolled, other, { _tag: "SessionStarted", session, courseId: other.courseId }])
    expect(failureOf(decideShowDiagram(elsewhere, show()))).toMatchObject({ _tag: "SessionClosed", session })
  })

  it("keeps a course to its quota of diagrams", () => {
    expect(Result.isSuccess(decideShowDiagram(ready, show({ shownInCourse: MAX_DIAGRAMS_PER_COURSE - 1 })))).toBe(true)
    const error = failureOf(decideShowDiagram(ready, show({ shownInCourse: MAX_DIAGRAMS_PER_COURSE })))
    expect(error).toMatchObject({ _tag: "QuotaExceeded", limit: MAX_DIAGRAMS_PER_COURSE })
  })
})

describe("decidePatchDiagram", () => {
  it("moves the diagram on one revision", () => {
    expect(Result.getOrThrow(decidePatchDiagram(ready, stored(), { session, expectedRevision: 3 }))).toEqual([
      { _tag: "DiagramPatched", diagramId, revision: 4, session, courseId: course }
    ])
  })

  it("refuses a patch made against another revision, naming the current one", () => {
    const error = failureOf(decidePatchDiagram(ready, stored(), { session, expectedRevision: 2 }))
    expect(error).toBeInstanceOf(StaleDiagramRevision)
    expect(error).toMatchObject({ diagramId, expected: 2, current: 3 })
    expect(error.message).toContain("send expectedRevision 3")
  })

  it("refuses a session of another course, or none", () => {
    const foreign = stored({ courseId: CourseId.make("rhetoric") })
    expect(failureOf(decidePatchDiagram(ready, foreign, { session, expectedRevision: 3 }))._tag).toBe("SessionClosed")
    const closed = { session: SessionHandle.make("s_gone"), expectedRevision: 3 }
    expect(failureOf(decidePatchDiagram(ready, stored(), closed))._tag).toBe("SessionClosed")
  })

  it("stops at the revision cap", () => {
    const last = stored({ revision: MAX_DIAGRAM_REVISIONS - 1 })
    expect(Result.isSuccess(decidePatchDiagram(ready, last, { session, expectedRevision: last.revision }))).toBe(true)
    const full = stored({ revision: MAX_DIAGRAM_REVISIONS })
    const error = failureOf(decidePatchDiagram(ready, full, { session, expectedRevision: MAX_DIAGRAM_REVISIONS }))
    expect(error).toMatchObject({ _tag: "QuotaExceeded", limit: MAX_DIAGRAM_REVISIONS })
  })
})

describe("decideRecordBoardAction", () => {
  const action = { session, revision: 2, picked: ["nodes/a", "edges/a->b"] }
  /** Why an action was refused: the reason of the InvalidBoardAction it failed with. */
  const reasonOf = (result: ReturnType<typeof decideRecordBoardAction>) => {
    const error = failureOf(result)
    if (!(error instanceof InvalidBoardAction)) throw new Error(`expected InvalidBoardAction, got ${error._tag}`)
    return error.reason
  }

  it("records what the learner picked, with the diagram's course and skill", () => {
    expect(Result.getOrThrow(decideRecordBoardAction(ready, stored(), action))).toEqual([
      {
        _tag: "BoardActionRecorded",
        diagramId,
        revision: 2,
        session,
        courseId: course,
        skillId: a,
        picked: action.picked
      }
    ])
  })

  it("stores each key once, as plain text", () => {
    const picked = ["  nodes/a", "nodes/a\u200b", "nodes/b"]
    const [event] = Result.getOrThrow(decideRecordBoardAction(ready, stored(), { ...action, picked }))
    expect(event).toMatchObject({ picked: ["nodes/a", "nodes/b"] })
  })

  it("refuses a revision the learner was never shown", () => {
    for (const revision of [0, 4, 1.5]) {
      expect(reasonOf(decideRecordBoardAction(ready, stored(), { ...action, revision }))).toContain("never shown")
    }
    expect(Result.isSuccess(decideRecordBoardAction(ready, stored(), { ...action, revision: 3 }))).toBe(true)
  })

  it("needs between one and the cap of parts, each a plain key", () => {
    const pick = (picked: ReadonlyArray<string>) => decideRecordBoardAction(ready, stored(), { ...action, picked })
    expect(reasonOf(pick([]))).toBe("it picks no part")
    const many = Array.from({ length: MAX_PICKED_PARTS + 1 }, (_, i) => `nodes/n${i}`)
    expect(reasonOf(pick(many))).toContain(`more than ${MAX_PICKED_PARTS}`)
    expect(Result.isSuccess(pick(many.slice(1)))).toBe(true)
    expect(reasonOf(pick(["nodes/a", "https://evil.example"]))).toContain("link")
    expect(reasonOf(pick(["<b>nodes/a</b>"]))).toContain("markup")
    expect(reasonOf(pick(["   "]))).toContain("empty")
  })

  it("refuses a session of another course", () => {
    const foreign = stored({ courseId: CourseId.make("rhetoric") })
    expect(failureOf(decideRecordBoardAction(ready, foreign, action))._tag).toBe("SessionClosed")
  })
})

describe("diagram events replay", () => {
  const shown = Result.getOrThrow(decideShowDiagram(ready, show()))
  const patched = Result.getOrThrow(
    decidePatchDiagram(ready, stored({ revision: 1 }), { session, expectedRevision: 1 })
  )
  const picked = Result.getOrThrow(
    decideRecordBoardAction(ready, stored({ revision: 2 }), { session, revision: 2, picked: ["nodes/a"] })
  )
  const events = [enrolled, started, ...shown, ...patched, ...picked]

  it("decides events that cross the wire and decode as they were", () => {
    const json = JSON.parse(JSON.stringify(Schema.encodeSync(Schema.Array(TutorEvent))(events)))
    expect(Schema.decodeUnknownSync(Schema.Array(TutorEvent))(json)).toEqual(events)
  })

  it("folds them: the session stays open and is seen at the last one, and no skill moves", () => {
    const records = log(events).map((r, i) => ({ ...r, occurredAt: DateTime.makeUnsafe(Date.UTC(2026, 11, 1, i)) }))
    const state = project(records, rules)
    expect(HashMap.get(state.sessions, session)).toMatchObject({
      _tag: "Some",
      value: { courseId: course, lastSeenAt: records.at(-1)?.occurredAt }
    })
    expect(state.skills).toEqual(ready.skills)
    // Any arrival order folds to the same state.
    expect(project([...records].reverse(), rules)).toEqual(state)
  })
})

describe("diagram errors", () => {
  const errors = [DiagramRejected, UnknownDiagram, StaleDiagramRevision, InvalidBoardAction] as const

  it.prop(
    "say what, why and the fix, and are never reported as faults",
    [Arbitrary.schema(Schema.Union(errors))],
    ([error]) => {
      expect(error.message).toMatch(/^[^]+\. [^]+\. Fix: [^]+\.$/)
      expect(error[ErrorReporter.ignore]).toBe(true)
    }
  )

  it("carry the problems effect-diagram found", () => {
    const error = new DiagramRejected({ problems: ["dangling-ref at /edges/a->zz/to: to names zz"] })
    expect(error.message).toContain("dangling-ref at /edges/a->zz/to")
  })

  it("round-trip through their Schemas, as a tool's failure does", () => {
    const error = new StaleDiagramRevision({ diagramId, expected: 1, current: 2 })
    const json = Schema.encodeSync(StaleDiagramRevision)(error)
    expect(json).toEqual({ _tag: "StaleDiagramRevision", diagramId, expected: 1, current: 2 })
    expect(Schema.decodeSync(StaleDiagramRevision)(json)).toEqual(error)
    expect(() => Schema.decodeUnknownSync(DiagramRejected)({ _tag: "DiagramRejected", problems: [] })).toThrow()
  })
})
