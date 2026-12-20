/**
 * Shared Effect Diagram v3 wire & domain contracts used across `@tutor/diagram`, `@tutor/core`,
 * `@tutor/learner-store`, `@tutor/ui`, `@tutor/api`, `@tutor/web`, and `@tutor/gallery`.
 *
 * Strictly host-free and pure: every surface and server package may import `@tutor/diagram/types`.
 */
import { Signal } from "@tutor/design-system/options"
import { Schema } from "effect"

/** All 33 built-in diagram type folders shipped by `@effect-diagram/types` 3.0.0. */
export const DIAGRAM_TYPES = [
  "agentflow",
  "architecture",
  "block",
  "c4",
  "class",
  "cynefin",
  "er",
  "eventmodeling",
  "flowchart",
  "gantt",
  "gitgraph",
  "info",
  "ishikawa",
  "journey",
  "kanban",
  "mindmap",
  "packet",
  "pie",
  "quadrant",
  "radar",
  "railroad",
  "requirement",
  "sankey",
  "sequence",
  "state",
  "swimlane",
  "timeline",
  "treemap",
  "treeview",
  "usecase",
  "venn",
  "wardley",
  "xychart"
] as const

export const DiagramTypeName = Schema.Literals(DIAGRAM_TYPES)
export type DiagramTypeName = typeof DiagramTypeName.Type

/** Simple Socratic Tutor node/edge diagram input (maps directly to an effect-diagram flowchart). */
export const SimpleDiagramNode = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  madeBy: Schema.Literals(["source", "tutor", "learner"]),
  name: Schema.optionalKey(Schema.String),
  why: Schema.optionalKey(Schema.String)
})
export type SimpleDiagramNode = typeof SimpleDiagramNode.Type

export const SimpleDiagramEdge = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  words: Schema.optionalKey(Schema.String),
  against: Schema.optionalKey(Schema.Boolean)
})
export type SimpleDiagramEdge = typeof SimpleDiagramEdge.Type

export const DiagramDirection = Schema.Literals(["down", "up", "right", "left"])
export type DiagramDirection = typeof DiagramDirection.Type

/** Input to check, draw, or open a diagram on the stage. */
export const DiagramSource = Schema.TaggedUnion({
  /** Native `@effect-diagram/types` JSON model for any of the 33 built-in types. */
  Model: {
    type: DiagramTypeName,
    model: Schema.Unknown
  },
  /** Mermaid source parsed by `@effect-diagram/doc/Mermaid` across all 33 types. */
  Mermaid: {
    text: Schema.String
  },
  /** Socratic Tutor's compact node/edge/signal model, adapted into an effect-diagram flowchart. */
  Simple: {
    label: Schema.String,
    nodes: Schema.Array(SimpleDiagramNode),
    edges: Schema.Array(SimpleDiagramEdge),
    signals: Schema.Record(Schema.String, Signal),
    direction: Schema.optionalKey(DiagramDirection)
  }
})
export type DiagramSource = typeof DiagramSource.Type

/** RFC 6902 JSON Patch operation accepted by `@effect-diagram/doc/Patch` and `patch_diagram`. */
export const DiagramPatchOp = Schema.Union([
  Schema.Struct({ op: Schema.Literal("add"), path: Schema.String, value: Schema.Unknown }),
  Schema.Struct({ op: Schema.Literal("remove"), path: Schema.String }),
  Schema.Struct({ op: Schema.Literal("replace"), path: Schema.String, value: Schema.Unknown }),
  Schema.Struct({ op: Schema.Literal("move"), from: Schema.String, path: Schema.String }),
  Schema.Struct({ op: Schema.Literal("copy"), from: Schema.String, path: Schema.String }),
  Schema.Struct({ op: Schema.Literal("test"), path: Schema.String, value: Schema.Unknown })
])
export type DiagramPatchOp = typeof DiagramPatchOp.Type

export const DiagramPatch = Schema.Array(DiagramPatchOp)
export type DiagramPatch = typeof DiagramPatch.Type

export const ProblemSeverity = Schema.Literals(["error", "warning", "info"])
export type ProblemSeverity = typeof ProblemSeverity.Type

/** Structured diagnostic returned by effect-diagram v3 checking/linting, with optional fixing JSON Patch. */
export const DiagramProblem = Schema.Struct({
  code: Schema.String,
  severity: ProblemSeverity,
  at: Schema.String,
  message: Schema.String,
  fix: Schema.optionalKey(DiagramPatch)
})
export type DiagramProblem = typeof DiagramProblem.Type

/** One accessible text outline item (depth 0 = top level). */
export const DiagramOutlineLine = Schema.Struct({
  text: Schema.String,
  depth: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
})
export type DiagramOutlineLine = typeof DiagramOutlineLine.Type

/** Result of checking a diagram through effect-diagram v3's unified pipeline. */
export const DiagramCheckReport = Schema.Struct({
  ok: Schema.Boolean,
  type: Schema.NullOr(DiagramTypeName),
  problems: Schema.Array(DiagramProblem),
  outline: Schema.Array(DiagramOutlineLine),
  summary: Schema.String,
  salvaged: Schema.optionalKey(Schema.Unknown)
})
export type DiagramCheckReport = typeof DiagramCheckReport.Type

/** A learner's interaction with a live effect-diagram v3 Board. */
export const BoardActionKind = Schema.Literals(["press", "drag", "patch", "select"])
export type BoardActionKind = typeof BoardActionKind.Type

export const TutorBoardAction = Schema.Struct({
  kind: BoardActionKind,
  part: Schema.String,
  picked: Schema.Array(Schema.String),
  label: Schema.optionalKey(Schema.String),
  patch: Schema.optionalKey(DiagramPatch)
})
export type TutorBoardAction = typeof TutorBoardAction.Type

/** Stored payload inside the Learner Durable Object `diagrams.body` JSON column. */
export const DiagramBody = Schema.Struct({
  version: Schema.Literal(3),
  type: DiagramTypeName,
  title: Schema.String,
  model: Schema.Unknown,
  outline: Schema.Array(DiagramOutlineLine),
  signals: Schema.optionalKey(Schema.Record(Schema.String, Signal)),
  mermaid: Schema.optionalKey(Schema.String)
})
export type DiagramBody = typeof DiagramBody.Type
