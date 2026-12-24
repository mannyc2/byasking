import { DateTime, Effect } from "effect"
import { and, desc, eq, isNotNull, isNull, max, sql } from "drizzle-orm"
import { CourseId, CourseVersion, InvalidSkillMap, UnknownCourse, validateSkillMap } from "@tutor/domain"
import type { CourseStore } from "@tutor/core/ports/CourseStore"
import { COUNTED, decidePublish, weekOf } from "@tutor/core/ports/courseRules"
import { type CourseDb, eachOf } from "../db/client.ts"
import { courseCounts, courseReports, courses, courseVersions, sources } from "../db/schema.ts"
import { editionOf, isLatest, open, openOwn, sharedView } from "./access.ts"

type Port = CourseStore["Service"]
type Input<K extends keyof Port> = Parameters<Port[K]>[0]

const nowMs = Effect.map(DateTime.now, DateTime.toEpochMillis)

/** Courses, their versions, totals and reports. */
export const courseRepo = (courseDb: CourseDb["Service"]) => {
  const { batch, db } = courseDb

  const createSharedCourse = Effect.fn("CourseStore.createSharedCourse")(function* (
    input: Input<"createSharedCourse">
  ) {
    const { courseId, description, owner, skills, title } = input
    const problems = validateSkillMap(skills)
    if (problems.length > 0) return yield* new InvalidSkillMap({ problems })
    const now = yield* nowMs
    const times = { createdAt: now, updatedAt: now }
    const course = {
      courseId,
      ownerLearnerId: owner,
      title,
      description,
      visibility: "private",
      latestVersion: 1
    } as const
    const draft = { courseId, version: 1, title, skills, summary: "" }
    yield* batch([
      db
        .insert(courses)
        .values({ ...course, ...times })
        .onConflictDoNothing(),
      db.insert(courseVersions).values(draft).onConflictDoNothing(),
      db.insert(courseCounts).values({ courseId }).onConflictDoNothing()
    ])
    return sharedView(yield* openOwn(courseDb, { courseId, owner }))
  })

  const listPublicCourses = Effect.fn("CourseStore.listPublicCourses")(function* (input: Input<"listPublicCourses">) {
    const { after, limit, query } = input
    // SQLite's lower() knows ASCII only, so a word is lowered the same way.
    const words = query.split(/\s+/).map((word) => word.replace(/[A-Z]/g, (letter) => letter.toLowerCase()))
    const said = sql`lower(${courses.title} || ' ' || ${courses.description})`
    const shared = and(
      eq(sources.courseId, courses.courseId),
      eq(sources.status, "ready"),
      sql`${sources.createdAt} <= ${courseVersions.publishedAt}`
    )
    const rows = yield* db
      .select({
        courseId: courses.courseId,
        title: courses.title,
        description: courses.description,
        version: courses.latestVersion,
        skills: sql<number>`json_array_length(${courseVersions.skills})`,
        sources: sql<number>`${db.$count(sources, shared)}`
      })
      .from(courses)
      .innerJoin(courseVersions, isLatest)
      .where(
        and(
          eq(courses.visibility, "public"),
          sql`NOT EXISTS (SELECT 1 FROM ${eachOf(words)} WHERE instr(${said}, value) = 0)`,
          after === undefined
            ? undefined
            : sql`(${courses.createdAt}, ${courses.courseId}) < (SELECT created_at, course_id FROM courses AS before WHERE before.course_id = ${after})`
        )
      )
      .orderBy(desc(courses.createdAt), desc(courses.courseId))
      .limit(limit + 1)
    const page = rows.slice(0, limit).map((row) => ({
      ...row,
      courseId: CourseId.make(row.courseId),
      version: CourseVersion.make(row.version)
    }))
    return { courses: page, nextAfter: rows.length > limit ? (page.at(-1)?.courseId ?? null) : null }
  })

  const publishCourse = Effect.fn("CourseStore.publishCourse")(function* (input: Input<"publishCourse">) {
    const { courseId, owner, rightsConfirmed, visibility } = input
    const { course, latest } = yield* openOwn(courseDb, { courseId, owner })
    const now = yield* DateTime.now
    const at = DateTime.toEpochMillis(now)
    const [newest] = yield* db
      .select({ at: max(sources.createdAt) })
      .from(sources)
      .where(and(eq(sources.courseId, courseId), eq(sources.status, "ready")))
    const sharedUntil = latest.publishedAt === null ? 0 : DateTime.toEpochMillis(latest.publishedAt)
    const sourcesAdded = (newest?.at ?? 0) > sharedUntil
    const next = yield* Effect.fromResult(decidePublish(latest, input, { now, sourcesAdded }))
    const { description = course.description } = input
    const version = { title: next.title, skills: next.skills, summary: next.summary, publishedAt: at }
    const isDraft = and(
      eq(courseVersions.courseId, courseId),
      eq(courseVersions.version, next.version),
      isNull(courseVersions.publishedAt)
    )
    yield* batch([
      // A version is written once. Two publishes at once would both write the next one, and the second fails whole.
      ...(next.version !== latest.version
        ? [db.insert(courseVersions).values({ courseId, version: next.version, ...version })]
        : next.publishedAt !== null
          ? [db.update(courseVersions).set(version).where(isDraft)]
          : []),
      db
        .update(courses)
        .set({
          title: next.title,
          description,
          visibility,
          latestVersion: next.version,
          updatedAt: at,
          ...(rightsConfirmed && { rightsConfirmedAt: at })
        })
        .where(eq(courses.courseId, courseId))
    ])
    return sharedView({ course: { ...course, description, visibility }, latest: next, mine: true })
  })

  const copyCourse = Effect.fn("CourseStore.copyCourse")(function* (seen: Input<"copyCourse">) {
    const { courseId, publishedAt, skills, title, version } = sharedView(yield* open(courseDb, seen))
    return publishedAt === null ? yield* new UnknownCourse({ courseId }) : { courseId, version, title, skills }
  })

  const listCourseVersions = Effect.fn("CourseStore.listCourseVersions")(function* (seen: Input<"listCourseVersions">) {
    const { course } = yield* open(courseDb, seen)
    const rows = yield* db
      .select()
      .from(courseVersions)
      .where(and(eq(courseVersions.courseId, course.courseId), isNotNull(courseVersions.publishedAt)))
      .orderBy(desc(courseVersions.version))
    return rows.map(editionOf)
  })

  const getOwnerCounts = Effect.fn("CourseStore.getOwnerCounts")(function* (owned: Input<"getOwnerCounts">) {
    const { course } = yield* openOwn(courseDb, owned)
    const week = weekOf(yield* DateTime.now)
    const [row] = yield* db.select().from(courseCounts).where(eq(courseCounts.courseId, course.courseId))
    return {
      enrolled: row?.enrolledCount ?? 0,
      activeThisWeek: row?.activeWeekBucket === week ? row.activeWeekCount : 0,
      finished: row?.finishedCount ?? 0
    }
  })

  const recordAnonymousCountEvent = Effect.fn("CourseStore.recordAnonymousCountEvent")(function* (
    input: Input<"recordAnonymousCountEvent">
  ) {
    const { activeWeekBucket, activeWeekCount, enrolledCount, finishedCount } = courseCounts
    const week = weekOf(yield* DateTime.now)
    const { by, of } = COUNTED[input.event]
    const moved = {
      enrolled: { enrolledCount: sql`max(0, ${enrolledCount} + ${by})` },
      finished: { finishedCount: sql`max(0, ${finishedCount} + ${by})` },
      active: {
        activeWeekBucket: week,
        activeWeekCount: sql`iif(${activeWeekBucket} = ${week}, ${activeWeekCount}, 0) + ${by}`
      }
    }
    yield* db.update(courseCounts).set(moved[of]).where(eq(courseCounts.courseId, input.courseId))
  })

  const reportCourse = Effect.fn("CourseStore.reportCourse")(function* (input: Input<"reportCourse">) {
    const { details, reason } = input
    const { course } = yield* open(courseDb, input)
    const reportId = sql`lower(hex(randomblob(16)))`
    const createdAt = yield* nowMs
    yield* db.insert(courseReports).values({ reportId, courseId: course.courseId, reason, details, createdAt })
  })

  return {
    createSharedCourse,
    getSharedCourse: (seen: Input<"getSharedCourse">) => Effect.map(open(courseDb, seen), sharedView),
    listPublicCourses,
    publishCourse,
    copyCourse,
    listCourseVersions,
    getOwnerCounts,
    recordAnonymousCountEvent,
    reportCourse
  }
}
