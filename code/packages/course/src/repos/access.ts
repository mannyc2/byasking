import { DateTime, Effect } from "effect"
import { and, eq } from "drizzle-orm"
import { CourseId, CourseVersion, type LearnerId, UnknownCourse } from "@tutor/domain"
import type { CourseEdition, SharedCourse } from "@tutor/core/capabilities/catalogue"
import { NotCourseOwner } from "@tutor/core/ports/CorpusSearch"
import type { Viewer } from "@tutor/core/ports/CourseStore"
import type { CourseDb } from "../db/client.ts"
import { courses, courseVersions } from "../db/schema.ts"

type Db = CourseDb["Service"]

/** A course and its latest version, for someone who may see it. */
export interface OpenCourse {
  readonly course: typeof courses.$inferSelect
  readonly latest: CourseEdition
  readonly mine: boolean
}

export const editionOf = (row: typeof courseVersions.$inferSelect): CourseEdition => ({
  version: CourseVersion.make(row.version),
  title: row.title,
  skills: row.skills,
  summary: row.summary,
  publishedAt: row.publishedAt === null ? null : DateTime.makeUnsafe(row.publishedAt)
})

/** A course's latest version belongs to it: both are written in one batch. */
export const isLatest = and(
  eq(courseVersions.courseId, courses.courseId),
  eq(courseVersions.version, courses.latestVersion)
)

/** The one place that says who may see a course. A private one is unknown to everyone but its owner. */
export const open = Effect.fnUntraced(function* (
  { db }: Db,
  { courseId, viewer }: { readonly courseId: CourseId; readonly viewer: Viewer }
) {
  const [row] = yield* db
    .select({ course: courses, latest: courseVersions })
    .from(courses)
    .innerJoin(courseVersions, isLatest)
    .where(eq(courses.courseId, courseId))
  const mine = row !== undefined && row.course.ownerLearnerId === viewer
  if (row === undefined || (row.course.visibility === "private" && !mine)) return yield* new UnknownCourse({ courseId })
  return { course: row.course, latest: editionOf(row.latest), mine } satisfies OpenCourse
})

export const openOwn = Effect.fnUntraced(function* (
  db: Db,
  { courseId, owner }: { readonly courseId: CourseId; readonly owner: LearnerId }
) {
  const opened = yield* open(db, { courseId, viewer: owner })
  return opened.mine ? opened : yield* new NotCourseOwner({ courseId })
})

/** A course as its readers see it: whether it is theirs, and never whose it is. */
export const sharedView = ({ course, latest, mine }: OpenCourse): SharedCourse => ({
  courseId: CourseId.make(course.courseId),
  title: latest.title,
  description: course.description,
  visibility: course.visibility,
  version: latest.version,
  skills: latest.skills,
  publishedAt: latest.publishedAt,
  mine
})
