import { Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import {
  CourseId,
  DiagramId,
  DiagramRevision,
  EventId,
  PlainText,
  SessionHandle,
  ShortPlan,
  SkillId
} from "@tutor/domain"
import { DiagramRejected, InvalidBoardAction, StaleDiagramRevision, UnknownDiagram } from "@tutor/domain/diagram"
import {
  DiagramBody,
  DiagramOutlineLine,
  DiagramPatch,
  DiagramProblem,
  DiagramSource,
  DiagramTypeName,
  ProblemSeverity,
  TutorBoardAction
} from "@tutor/diagram/types"
import { Instant } from "../views.ts"

// What the diagram tools take and answer with, and the HTTP status each of their failures answers as.

/** Every failure only a diagram tool declares, with the HTTP status it answers as. */
export const DiagramDeclared = {
  DiagramRejected: DiagramRejected.pipe(HttpApiSchema.status(422)),
  UnknownDiagram: UnknownDiagram.pipe(HttpApiSchema.status(404)),
  StaleDiagramRevision: StaleDiagramRevision.pipe(HttpApiSchema.status(409)),
  InvalidBoardAction: InvalidBoardAction.pipe(HttpApiSchema.status(422))
} as const

/** At most this many characters describe what a diagram should show. */
export const MAX_DIAGRAM_NEED = 500

export const GuideDiagram = Schema.Struct({
  /** What the picture should show, in a few words: the guide ranks the types for it. */
  need: Schema.optional(PlainText(MAX_DIAGRAM_NEED)),
  /** A type to learn to write: its JSON Schema, an example and its problem codes. */
  type: Schema.optional(DiagramTypeName)
})
export type GuideDiagram = typeof GuideDiagram.Type

export const DiagramTypeAdvice = Schema.Struct({ type: DiagramTypeName, use: Schema.String, avoid: Schema.String })
export type DiagramTypeAdvice = typeof DiagramTypeAdvice.Type

export const DiagramCode = Schema.Struct({
  code: Schema.String,
  severity: ProblemSeverity,
  summary: Schema.String,
  fix: Schema.optional(Schema.String)
})

export const DiagramTypeDetail = Schema.Struct({
  type: DiagramTypeName,
  use: Schema.String,
  avoid: Schema.String,
  /** The model's JSON Schema (draft 2020-12). */
  jsonSchema: Schema.Unknown,
  /** One diagram of the type, as `Model` JSON and as Mermaid: either one is a source `check_diagram` takes. */
  example: Schema.Struct({ model: Schema.Unknown, mermaid: Schema.String }),
  /** The problems a check of this type can report, and what fixes each. */
  codes: Schema.Array(DiagramCode)
})
export type DiagramTypeDetail = typeof DiagramTypeDetail.Type

export const DiagramGuide = Schema.Struct({
  advice: Schema.String,
  types: Schema.Array(DiagramTypeAdvice),
  detail: Schema.NullOr(DiagramTypeDetail)
})
export type DiagramGuide = typeof DiagramGuide.Type

export const CheckDiagram = Schema.Struct({ source: DiagramSource })
export type CheckDiagram = typeof CheckDiagram.Type

export const ShowDiagram = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  courseId: CourseId,
  skillId: SkillId,
  source: DiagramSource,
  /** The diagram's title, over the model's own. */
  title: Schema.optional(ShortPlan)
})
export type ShowDiagram = typeof ShowDiagram.Type

export const DiagramShownView = Schema.Struct({
  diagramId: DiagramId,
  revision: DiagramRevision,
  type: DiagramTypeName,
  title: Schema.String,
  outline: Schema.Array(DiagramOutlineLine),
  /** Problems worth fixing that didn't stop the diagram showing. */
  warnings: Schema.Array(DiagramProblem)
})
export type DiagramShownView = typeof DiagramShownView.Type

export const PatchDiagram = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  /** The revision the patch was made against: the one `get_diagram` or the last write answered with. */
  expectedRevision: DiagramRevision,
  patch: DiagramPatch.check(Schema.isMinLength(1, { message: "it changes nothing" }))
})
export type PatchDiagram = typeof PatchDiagram.Type

export const DiagramPatchedView = Schema.Struct({
  diagramId: DiagramId,
  revision: DiagramRevision,
  outline: Schema.Array(DiagramOutlineLine),
  /** The patch that takes this revision back to the one before, to send as the next patch. */
  undo: DiagramPatch,
  warnings: Schema.Array(DiagramProblem)
})
export type DiagramPatchedView = typeof DiagramPatchedView.Type

export const RecordBoardAction = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  /** The revision the learner acted on. */
  revision: DiagramRevision,
  action: TutorBoardAction
})
export type RecordBoardAction = typeof RecordBoardAction.Type

export const BoardActionView = Schema.Struct({
  /** What `record_check` takes as `answerRef`. */
  eventId: EventId,
  diagramId: DiagramId,
  revision: DiagramRevision,
  picked: Schema.Array(Schema.String)
})
export type BoardActionView = typeof BoardActionView.Type

export const DiagramFormat = Schema.Literals(["json", "svg"])
export type DiagramFormat = typeof DiagramFormat.Type

export const GetDiagram = Schema.Struct({ diagramId: DiagramId, format: Schema.optional(DiagramFormat) })
export type GetDiagram = typeof GetDiagram.Type

export const DiagramView = Schema.Struct({
  diagramId: DiagramId,
  courseId: CourseId,
  skillId: SkillId,
  revision: DiagramRevision,
  updatedAt: Instant,
  body: DiagramBody,
  /** The drawing as an SVG document, when `format` asked for one. */
  svg: Schema.NullOr(Schema.String)
})
export type DiagramView = typeof DiagramView.Type

export const ListDiagrams = Schema.Struct({ courseId: CourseId, skillId: Schema.optional(SkillId) })
export type ListDiagrams = typeof ListDiagrams.Type

export const DiagramListing = Schema.Struct({
  diagramId: DiagramId,
  courseId: CourseId,
  skillId: SkillId,
  revision: DiagramRevision,
  updatedAt: Instant,
  type: DiagramTypeName,
  title: Schema.String
})
export type DiagramListing = typeof DiagramListing.Type

export const DiagramsView = Schema.Struct({ diagrams: Schema.Array(DiagramListing) })
export type DiagramsView = typeof DiagramsView.Type
