import { Array as Arr, HashMap, Option, Result, Schema, SchemaIssue } from "effect"
import {
  type DiagramRecordSummary,
  InvalidBoardAction,
  MAX_DIAGRAM_REVISIONS,
  MAX_DIAGRAMS_PER_COURSE,
  MAX_PICKED_PARTS,
  PartKey,
  StaleDiagramRevision
} from "../diagram.ts"
import { QuotaExceeded, SessionClosed, UnknownCourse, UnknownSkill } from "../errors.ts"
import type { TutorEvent } from "../events.ts"
import type { CourseId, DiagramId, SessionHandle, SkillId } from "../ids.ts"
import { findSkill, type LearnerProjection, type OpenSession } from "../projection.ts"
import { openSession } from "./lookup.ts"

/** An open session that is tutoring `courseId`. One open for another course can't show or change its diagrams. */
const sessionFor = (
  state: LearnerProjection,
  session: SessionHandle,
  courseId: CourseId
): Result.Result<OpenSession, SessionClosed> =>
  Result.flatMap(openSession(state, session), (open) =>
    open.courseId === courseId ? Result.succeed(open) : Result.fail(new SessionClosed({ session }))
  )

export interface ShowDiagram {
  readonly diagramId: DiagramId
  readonly session: SessionHandle
  readonly courseId: CourseId
  readonly skillId: SkillId
  /** How many diagrams the course keeps already. */
  readonly shownInCourse: number
}

/** Shows a new diagram, at revision 1, for a skill of an enrolled course, in a session tutoring that course. */
export const decideShowDiagram = (
  state: LearnerProjection,
  { courseId, diagramId, session, shownInCourse, skillId }: ShowDiagram
): Result.Result<ReadonlyArray<TutorEvent>, UnknownCourse | UnknownSkill | SessionClosed | QuotaExceeded> =>
  Result.gen(function* () {
    if (!HashMap.has(state.courses, courseId)) return yield* Result.fail(new UnknownCourse({ courseId }))
    if (Option.isNone(findSkill(state, courseId, skillId))) return yield* Result.fail(new UnknownSkill({ skillId }))
    yield* sessionFor(state, session, courseId)
    if (shownInCourse >= MAX_DIAGRAMS_PER_COURSE) {
      return yield* Result.fail(new QuotaExceeded({ quota: "diagrams per course", limit: MAX_DIAGRAMS_PER_COURSE }))
    }
    return [{ _tag: "DiagramShown", diagramId, revision: 1, session, courseId, skillId }]
  })

export interface PatchDiagram {
  readonly session: SessionHandle
  /** The revision the caller changed. */
  readonly expectedRevision: number
}

/** Moves a diagram on one revision, if nobody else moved it since the caller read it. */
export const decidePatchDiagram = (
  state: LearnerProjection,
  existing: DiagramRecordSummary,
  { expectedRevision, session }: PatchDiagram
): Result.Result<ReadonlyArray<TutorEvent>, SessionClosed | StaleDiagramRevision | QuotaExceeded> =>
  Result.gen(function* () {
    const { courseId, diagramId, revision } = existing
    yield* sessionFor(state, session, courseId)
    if (expectedRevision !== revision) {
      return yield* Result.fail(new StaleDiagramRevision({ diagramId, expected: expectedRevision, current: revision }))
    }
    if (revision >= MAX_DIAGRAM_REVISIONS) {
      return yield* Result.fail(new QuotaExceeded({ quota: "revisions per diagram", limit: MAX_DIAGRAM_REVISIONS }))
    }
    return [{ _tag: "DiagramPatched", diagramId, revision: revision + 1, session, courseId }]
  })

export interface RecordBoardAction {
  readonly session: SessionHandle
  /** The revision the learner was looking at. */
  readonly revision: number
  /** The part keys they picked, such as `nodes/a`. */
  readonly picked: ReadonlyArray<string>
}

const decodePartKey = Schema.decodeUnknownResult(PartKey)
const issueText = SchemaIssue.makeFormatterDefault()

/** Each picked key as stored: plain text, normalized, or why one isn't. */
const partKeys = (picked: ReadonlyArray<string>): Result.Result<ReadonlyArray<string>, InvalidBoardAction> =>
  Result.all(
    picked.map((key) =>
      Result.mapError(
        decodePartKey(key),
        ({ issue }) =>
          new InvalidBoardAction({ reason: `part key "${key.slice(0, 40)}" is refused: ${issueText(issue)}` })
      )
    )
  )

/**
 * Records what a learner picked on a shown revision of a diagram. Its id is the write's own eventId, which
 * `record_check` takes as `answerRef`.
 */
export const decideRecordBoardAction = (
  state: LearnerProjection,
  existing: DiagramRecordSummary,
  { picked, revision, session }: RecordBoardAction
): Result.Result<ReadonlyArray<TutorEvent>, SessionClosed | InvalidBoardAction> =>
  Result.gen(function* () {
    const { courseId, diagramId, skillId } = existing
    yield* sessionFor(state, session, courseId)
    if (!Number.isInteger(revision) || revision < 1 || revision > existing.revision) {
      const reason = `revision ${revision} was never shown; the diagram is at revision ${existing.revision}`
      return yield* Result.fail(new InvalidBoardAction({ reason }))
    }
    if (picked.length === 0) return yield* Result.fail(new InvalidBoardAction({ reason: "it picks no part" }))
    if (picked.length > MAX_PICKED_PARTS) {
      const reason = `it picks ${picked.length} parts, more than ${MAX_PICKED_PARTS}`
      return yield* Result.fail(new InvalidBoardAction({ reason }))
    }
    const keys = Arr.dedupe(yield* partKeys(picked))
    return [{ _tag: "BoardActionRecorded", diagramId, revision, session, courseId, skillId, picked: keys }]
  })
