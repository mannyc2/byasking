/** Who is reading a course, and whether they may. */
import { Context, Effect, Option } from "effect"
import type { CourseId, LearnerId } from "@tutor/domain"
import type { LearnerStore } from "../ports/LearnerStore.ts"
import { findCourse } from "./catalogue.ts"

/** Whoever reads a course's texts: a learner and their own courses, or null for a visitor who isn't signed in. */
export type Reader = { readonly learnerId: LearnerId; readonly courses: LearnerStore["Service"] } | null

/** The reader a request comes from. The catalogue and the texts of shared courses are open to anyone with the link. */
export class CurrentReader extends Context.Service<CurrentReader, { readonly reader: Reader }>()(
  "@tutor/core/capabilities/courseReader/CurrentReader"
) {}

/** The course to read, or none for a learner's own course that has nothing in the catalogue yet. */
export const openFor = Effect.fnUntraced(function* (reader: Reader, courseId: CourseId) {
  const viewer = reader?.learnerId ?? null
  const found = Effect.map(findCourse(viewer, courseId), (course) => ({ courseId: course.courseId, viewer }))
  return yield* Effect.catchTag(Effect.asSome(found), "UnknownCourse", (unknown) =>
    reader === null ? Effect.fail(unknown) : Effect.as(reader.courses.getCourse({ courseId }), Option.none())
  )
})
