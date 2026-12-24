import { Context, type Effect, type Option, Schema } from "effect"
import {
  CourseId,
  DiagramId,
  DiagramRevision,
  EventId,
  type SessionClosed,
  SessionHandle,
  SkillId,
  type UnknownCourse,
  type UnknownSkill,
  type WriteRefused
} from "@tutor/domain"
import {
  DiagramRecordSummary,
  type InvalidBoardAction,
  type StaleDiagramRevision,
  type UnknownDiagram
} from "@tutor/domain/diagram"
import { DiagramBody } from "@tutor/diagram/types"

/** A diagram as a store keeps it: its metadata and its latest revision's body. */
export const StoredDiagram = Schema.Struct({ ...DiagramRecordSummary.fields, body: DiagramBody })
export type StoredDiagram = typeof StoredDiagram.Type

/** A board action once stored. Its `eventId` is what `record_check` takes as `answerRef`. */
export const RecordedAction = Schema.Struct({
  eventId: EventId,
  diagramId: DiagramId,
  revision: DiagramRevision,
  picked: Schema.Array(Schema.String),
  recordedAt: Schema.DateTimeUtcFromString
})
export type RecordedAction = typeof RecordedAction.Type

/** A checked body to show as a new diagram. The diagram's id comes from `eventId` (`diagramIdFor`). */
export const ShowDiagramInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  courseId: CourseId,
  skillId: SkillId,
  body: DiagramBody
})
export type ShowDiagramInput = typeof ShowDiagramInput.Type

/** A checked body to store as the next revision, if the diagram is still at `expectedRevision`. */
export const PatchDiagramInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  expectedRevision: DiagramRevision,
  body: DiagramBody
})
export type PatchDiagramInput = typeof PatchDiagramInput.Type

export const RecordActionInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  revision: DiagramRevision,
  picked: Schema.Array(Schema.String)
})
export type RecordActionInput = typeof RecordActionInput.Type

export type ShowRefusal = UnknownCourse | UnknownSkill | SessionClosed | WriteRefused
export type PatchRefusal = UnknownDiagram | SessionClosed | StaleDiagramRevision | WriteRefused
export type ActionRefusal = UnknownDiagram | SessionClosed | InvalidBoardAction | WriteRefused

/**
 * One learner's diagrams, bound to the caller like `LearnerStore`. Each write decides on the learner's projection,
 * appends its event (`DiagramShown`, `DiagramPatched`, `BoardActionRecorded`) and stores the body in one atomic step,
 * idempotently by `eventId`. A patch lands only on the revision it was made against.
 */
export class DiagramStore extends Context.Service<
  DiagramStore,
  {
    readonly show: (input: ShowDiagramInput) => Effect.Effect<StoredDiagram, ShowRefusal>
    readonly patch: (input: PatchDiagramInput) => Effect.Effect<StoredDiagram, PatchRefusal>
    readonly recordAction: (input: RecordActionInput) => Effect.Effect<RecordedAction, ActionRefusal>
    readonly get: (diagramId: DiagramId) => Effect.Effect<Option.Option<StoredDiagram>>
    /** A course's diagrams, newest first, or one skill's. */
    readonly listForCourse: (courseId: CourseId, skillId?: SkillId) => Effect.Effect<ReadonlyArray<StoredDiagram>>
  }
>()("@tutor/core/ports/DiagramStore") {}
