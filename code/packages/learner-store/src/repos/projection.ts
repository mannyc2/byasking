import { Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import { and, asc, eq, isNotNull, isNull, min, sql } from "drizzle-orm"
import {
  Card,
  CourseId,
  courseSkills,
  CourseVersion,
  type LearnerProjection,
  Level,
  PROJECTION_VERSION,
  SkillId
} from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { enrolments, skillState } from "../db/schema.ts"
import { nowMs, utcOption } from "../db/time.ts"

/** The read model pages and agents fetch: enrolled courses and their skills, straight from the projection tables. */
export const SkillView = Schema.Struct({
  skillId: SkillId,
  name: Schema.String,
  prerequisites: Schema.Array(SkillId),
  level: Level,
  dueAt: Schema.NullOr(Schema.DateTimeUtcFromMillis),
  misconceptions: Schema.Array(Schema.String),
  version: Schema.Int
})
export type SkillView = typeof SkillView.Type

export const CourseView = Schema.Struct({
  courseId: CourseId,
  title: Schema.String,
  version: CourseVersion,
  skills: Schema.Array(SkillView)
})
export type CourseView = typeof CourseView.Type

export const LearnerView = Schema.Struct({ courses: Schema.Array(CourseView) })
export type LearnerView = typeof LearnerView.Type

const encodeCard = Schema.encodeSync(Card)
const decodeSkill = Schema.decodeUnknownSync(SkillView)

/** Keeps skill_state and enrolments in step with the log, and answers the reads that don't need a replay. */
export class ProjectionStore extends Context.Service<
  ProjectionStore,
  {
    /** Writes the projection's rows for the given courses. Runs inside the write's transaction. */
    readonly persist: (projection: LearnerProjection, courses: Iterable<CourseId>) => Effect.Effect<void, DbError>
    /** Removes a deleted course from the projection tables. */
    readonly forgetCourse: (courseId: CourseId) => Effect.Effect<void, DbError>
    /** The earliest review due across the learner's live courses: when the object's alarm should next fire. */
    readonly nextDueAt: Effect.Effect<Option.Option<DateTime.Utc>, DbError>
    readonly view: Effect.Effect<LearnerView, DbError>
  }
>()("@tutor/learner-store/repos/projection/ProjectionStore") {
  static readonly layer = Layer.effect(
    ProjectionStore,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const persist = Effect.fn("ProjectionStore.persist")(function* (
        projection: LearnerProjection,
        courses: Iterable<CourseId>
      ) {
        const now = yield* nowMs
        for (const courseId of new Set(courses)) {
          const found = HashMap.get(projection.courses, courseId)
          if (Option.isNone(found)) continue
          const course = found.value
          yield* db
            .insert(enrolments)
            .values({ courseId, title: course.title, version: course.version, enrolledAt: now })
            .onConflictDoUpdate({ target: enrolments.courseId, set: { title: course.title, version: course.version } })
          const rows = courseSkills(projection, course).map((s) => ({
            courseId,
            skillId: s.skillId,
            name: s.name,
            prerequisites: s.prerequisites,
            level: s.level,
            card: encodeCard(s.card),
            dueAt: s.card.due === null ? null : DateTime.toEpochMillis(s.card.due),
            lastEvidenceAt: s.lastEvidenceAt === null ? null : DateTime.toEpochMillis(s.lastEvidenceAt),
            misconceptions: s.misconceptions,
            version: s.version,
            projectionVersion: PROJECTION_VERSION
          }))
          if (rows.length === 0) continue
          yield* db
            .insert(skillState)
            .values(rows)
            .onConflictDoUpdate({
              target: [skillState.courseId, skillState.skillId],
              set: {
                name: sql`excluded.name`,
                prerequisites: sql`excluded.prerequisites`,
                level: sql`excluded.level`,
                card: sql`excluded.card`,
                dueAt: sql`excluded.due_at`,
                lastEvidenceAt: sql`excluded.last_evidence_at`,
                misconceptions: sql`excluded.misconceptions`,
                version: sql`excluded.version`,
                projectionVersion: sql`excluded.projection_version`
              }
            })
        }
      })

      const forgetCourse = Effect.fn("ProjectionStore.forgetCourse")(function* (courseId: CourseId) {
        yield* db.delete(skillState).where(eq(skillState.courseId, courseId))
        yield* db.delete(enrolments).where(eq(enrolments.courseId, courseId))
      })

      const nextDueAt = db
        .select({ next: min(skillState.dueAt) })
        .from(skillState)
        .where(
          and(
            isNotNull(skillState.dueAt),
            sql`${skillState.courseId} IN (SELECT course_id FROM enrolments WHERE deleted_at IS NULL)`
          )
        )
        .pipe(
          Effect.map((rows) => utcOption(rows[0]?.next ?? null)),
          Effect.withSpan("ProjectionStore.nextDueAt")
        )

      const view = Effect.gen(function* () {
        const courses = yield* db
          .select()
          .from(enrolments)
          .where(isNull(enrolments.deletedAt))
          .orderBy(asc(enrolments.enrolledAt))
        // Skills by id, so the view is the same on every read.
        const skills = yield* db.select().from(skillState).orderBy(asc(skillState.courseId), asc(skillState.skillId))
        return {
          courses: courses.map((c) => ({
            courseId: CourseId.make(c.courseId),
            title: c.title,
            version: CourseVersion.make(c.version),
            skills: skills
              .filter((s) => s.courseId === c.courseId)
              .map((s) =>
                decodeSkill({
                  skillId: s.skillId,
                  name: s.name,
                  prerequisites: s.prerequisites,
                  level: s.level,
                  dueAt: s.dueAt,
                  misconceptions: s.misconceptions,
                  version: s.version
                })
              )
          }))
        }
      }).pipe(Effect.withSpan("ProjectionStore.view"))

      return ProjectionStore.of({ persist, forgetCourse, nextDueAt, view })
    })
  )
}
