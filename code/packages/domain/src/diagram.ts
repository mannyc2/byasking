import { ErrorReporter, Schema } from "effect"
import { DiagramRevision } from "./events.ts"
import { CourseId, DiagramId, type EventId, SkillId } from "./ids.ts"
import { PlainText } from "./text.ts"

// A diagram the tutor shows on the stage: what one store keeps of it, and how a write about it can be refused. Its
// body (the effect-diagram model) belongs to `@tutor/diagram`; the domain only counts, keys and orders it.

/** The most diagrams one course keeps: a course is a lesson, not a gallery. */
export const MAX_DIAGRAMS_PER_COURSE = 100
/** The most revisions a diagram reaches. Past it, show a new diagram instead of patching the old one again. */
export const MAX_DIAGRAM_REVISIONS = 500
/** The most parts one board action can pick. */
export const MAX_PICKED_PARTS = 32
/** The longest part key, such as `nodes/a` or `edges/a->b`, a board action can name. */
export const MAX_PART_KEY = 200

/** A part key a learner picked: plain text, never empty, at most {@link MAX_PART_KEY} characters. */
export const PartKey = PlainText(MAX_PART_KEY).check(Schema.isMinLength(1, { message: "it is empty" }))
export type PartKey = typeof PartKey.Type

/** What a store keeps about a diagram besides its body. */
export const DiagramRecordSummary = Schema.Struct({
  diagramId: DiagramId,
  courseId: CourseId,
  skillId: SkillId,
  revision: DiagramRevision,
  /** When its last revision was stored, as ISO 8601 text on the wire. */
  updatedAt: Schema.DateTimeUtcFromString
})
export type DiagramRecordSummary = typeof DiagramRecordSummary.Type

/**
 * A new diagram's id, from the eventId of the write that shows it. A retried show names the same diagram, so it
 * lands once, and no id is minted where nothing is stored.
 */
export const diagramIdFor = (eventId: EventId): DiagramId => DiagramId.make(`dgm_${eventId}`)

export class DiagramRejected extends Schema.TaggedError<DiagramRejected, { readonly brand: unique symbol }>()(
  "DiagramRejected",
  { problems: Schema.NonEmptyArray(Schema.String) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The diagram wasn't stored: ${this.problems.join("; ")}. effect-diagram found errors that would draw it wrong. Fix: apply each problem's fix (check_diagram returns them as JSON Patches) and send it again.`
  }
}

export class UnknownDiagram extends Schema.TaggedError<UnknownDiagram, { readonly brand: unique symbol }>()(
  "UnknownDiagram",
  { diagramId: DiagramId }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No diagram "${this.diagramId}" for this learner. Diagram ids come from show_diagram and list_diagrams. Fix: call list_diagrams for the course and use one of its diagramIds.`
  }
}

export class StaleDiagramRevision extends Schema.TaggedError<StaleDiagramRevision, { readonly brand: unique symbol }>()(
  "StaleDiagramRevision",
  { diagramId: DiagramId, expected: DiagramRevision, current: DiagramRevision }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Diagram ${this.diagramId} is at revision ${this.current}, not ${this.expected}. It changed since you read it. Fix: call get_diagram, make the patch against revision ${this.current} and send expectedRevision ${this.current}.`
  }
}

export class InvalidBoardAction extends Schema.TaggedError<InvalidBoardAction, { readonly brand: unique symbol }>()(
  "InvalidBoardAction",
  { reason: Schema.String }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The board action was refused: ${this.reason}. An action names parts of a revision the learner was shown. Fix: send the part keys the learner picked, with the revision they were looking at.`
  }
}

export type DiagramError = DiagramRejected | UnknownDiagram | StaleDiagramRevision | InvalidBoardAction
