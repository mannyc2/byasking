import type { CourseStage } from "@tutor/core/ports/StageStore"
import type { CourseId } from "@tutor/domain"

/** A course with no session open, and nothing of the learner's on its map. */
export const emptyStage = (courseId: CourseId): CourseStage => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})
