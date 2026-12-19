import { Schema } from "effect"
import { CourseId, DiagramId, DiagramRevision, JobId } from "@tutor/domain"
import { JobStatus } from "./ports/JobRunner.ts"

/** What the live socket tells an open page: something moved, so fetch the part that did. */
export const LiveChange = Schema.TaggedUnion({
  ProjectionChanged: { courseId: Schema.NullOr(CourseId), seq: Schema.Int },
  DiagramChanged: { diagramId: DiagramId, courseId: CourseId, revision: DiagramRevision },
  JobChanged: { jobId: JobId, status: JobStatus }
})
export type LiveChange = typeof LiveChange.Type
