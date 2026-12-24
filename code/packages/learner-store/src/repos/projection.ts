import { Array as Arr, Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import { and, asc, count, eq, gt, isNull, lte, max, min, not, sql } from "drizzle-orm"
import {
  CourseId,
  type CourseState,
  CourseVersion,
  findSkill,
  type LearnerProjection,
  Level,
  SkillId,
  SkillKey,
  type SkillState,
  type TutorEvent
} from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { diagrams, enrolments, sessions as sessionRows, skillState } from "../db/schema.ts"
import { insertsOf, isOneOf } from "../db/statements.ts"
import { nowMs, utcOption } from "../db/time.ts"
import { courseRow, skillRow, toCourse, toSkill } from "./projectionRows.ts"
import { SessionRepo } from "./sessions.ts"

/** The stage's tables (see `BeatsRepo`) that this learner's database has. Each keeps its course in `course_id`. */
export const STAGE_TABLES = ["stage_beats", "stage_answers", "stage_own_nodes", "stage_steers"] as const
const STAGE_TABLES_PRESENT = sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${sql.join(
  STAGE_TABLES.map((name) => sql`${name}`),
  sql`, `
)})`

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

const decodeSkill = Schema.decodeUnknownSync(SkillView)

const inLiveCourse = sql`${skillState.courseId} IN (SELECT course_id FROM enrolments WHERE deleted_at IS NULL)`

const skillsOf = (projection: LearnerProjection, courseId: CourseId) =>
  Arr.fromIterable(HashMap.values(projection.skills)).filter((s) => s.courseId === courseId)

/** The skills an event changes: all of them when its course is enrolled, or else the one it names. */
const changedBy = (projection: LearnerProjection, event: TutorEvent): ReadonlyArray<SkillState> => {
  if (event._tag === "Enrolled") return skillsOf(projection, event.courseId)
  return "skillId" in event ? Option.toArray(findSkill(projection, event.courseId, event.skillId)) : []
}

/**
 * The projection as tables, in step with the log: each write saves what its events changed, in its own transaction.
 * Reads come from here, so none of them has to replay the log.
 */
export class ProjectionStore extends Context.Service<
  ProjectionStore,
  {
    /** Saves what `events` changed, from the projection after them. Runs inside the write's transaction. */
    readonly persist: (projection: LearnerProjection, events: ReadonlyArray<TutorEvent>) => Effect.Effect<void, DbError>
    /** Replaces everything saved with `projection`. */
    readonly replace: (projection: LearnerProjection) => Effect.Effect<void, DbError>
    /** The projection, as last saved. Sessions left idle for hours are missing: they are closed here, not in the log. */
    readonly load: Effect.Effect<LearnerProjection, DbError>
    /** Removes everything kept under a deleted course: its enrolment, skills, sessions, diagrams and stage. */
    readonly forgetCourse: (courseId: CourseId) => Effect.Effect<void, DbError>
    /** The earliest review due after `after`, across the learner's courses. One overdue already never hides it. */
    readonly nextDueAt: (after: DateTime.Utc) => Effect.Effect<Option.Option<DateTime.Utc>, DbError>
    /** The reviews due at `at`: how many, and when the latest of them fell due. */
    readonly dueBy: (
      at: DateTime.Utc
    ) => Effect.Effect<{ readonly count: number; readonly latest: Option.Option<DateTime.Utc> }, DbError>
    readonly view: Effect.Effect<LearnerView, DbError>
  }
>()("@tutor/learner-store/repos/projection/ProjectionStore") {
  static readonly layer = Layer.effect(
    ProjectionStore,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const sessions = yield* SessionRepo

      const saveCourse = Effect.fnUntraced(function* (projection: LearnerProjection, course: CourseState) {
        const row = courseRow(course)
        yield* db
          .insert(enrolments)
          .values({ ...row, enrolledAt: yield* nowMs })
          .onConflictDoUpdate({ target: enrolments.courseId, set: row })
        const open = Arr.fromIterable(HashMap.values(projection.sessions))
        yield* sessions.sync(
          course,
          open.filter((s) => s.courseId === course.courseId)
        )
      })

      const saveSkills = Effect.fnUntraced(function* (skills: Iterable<SkillState>) {
        for (const rows of insertsOf(skillState, Arr.fromIterable(skills).map(skillRow))) {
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
                lastRatedDay: sql`excluded.last_rated_day`,
                evidence: sql`excluded.evidence`,
                lastEvidenceAt: sql`excluded.last_evidence_at`,
                misconceptions: sql`excluded.misconceptions`,
                version: sql`excluded.version`,
                projectionVersion: sql`excluded.projection_version`
              }
            })
        }
      })

      const persist = Effect.fn("ProjectionStore.persist")(function* (
        projection: LearnerProjection,
        events: ReadonlyArray<TutorEvent>
      ) {
        for (const courseId of new Set(events.map((e) => e.courseId))) {
          const course = HashMap.get(projection.courses, courseId)
          if (Option.isSome(course)) yield* saveCourse(projection, course.value)
        }
        yield* saveSkills(new Set(events.flatMap((e) => changedBy(projection, e))))
      })

      const replace = Effect.fn("ProjectionStore.replace")(function* (projection: LearnerProjection) {
        const courses = Arr.fromIterable(HashMap.values(projection.courses))
        const known = isOneOf(
          enrolments.courseId,
          courses.map((c) => c.courseId)
        )
        yield* db.delete(enrolments).where(not(known))
        yield* db.delete(skillState)
        yield* Effect.forEach(courses, (course) => saveCourse(projection, course), { concurrency: 1, discard: true })
        yield* saveSkills(HashMap.values(projection.skills))
      })

      const load = Effect.gen(function* () {
        const courses = yield* db.select().from(enrolments).where(isNull(enrolments.deletedAt))
        const skills = yield* db.select().from(skillState).where(inLiveCourse)
        return {
          courses: HashMap.fromIterable(courses.map(toCourse).map((c) => [c.courseId, c] as const)),
          skills: HashMap.fromIterable(
            skills.map(toSkill).map((s) => [new SkillKey({ courseId: s.courseId, skillId: s.skillId }), s] as const)
          ),
          sessions: HashMap.fromIterable((yield* sessions.allOpen).map((s) => [s.session, s] as const))
        }
      }).pipe(Effect.withSpan("ProjectionStore.load"))

      const forgetCourse = Effect.fn("ProjectionStore.forgetCourse")(function* (courseId: CourseId) {
        for (const table of [skillState, sessionRows, diagrams]) {
          yield* db.delete(table).where(eq(table.courseId, courseId))
        }
        // The stage's tables are made by its repo when it first runs, so only the ones there are emptied.
        const present = yield* db.all<{ name: string }>(STAGE_TABLES_PRESENT)
        for (const { name } of present) {
          yield* db.run(sql`DELETE FROM ${sql.identifier(name)} WHERE course_id = ${courseId}`)
        }
        yield* db.delete(enrolments).where(eq(enrolments.courseId, courseId))
      })

      const nextDueAt = Effect.fn("ProjectionStore.nextDueAt")(function* (after: DateTime.Utc) {
        const rows = yield* db
          .select({ next: min(skillState.dueAt) })
          .from(skillState)
          .where(and(gt(skillState.dueAt, DateTime.toEpochMillis(after)), inLiveCourse))
        return utcOption(rows[0]?.next ?? null)
      })

      const dueBy = Effect.fn("ProjectionStore.dueBy")(function* (at: DateTime.Utc) {
        const rows = yield* db
          .select({ count: count(), latest: max(skillState.dueAt) })
          .from(skillState)
          .where(and(lte(skillState.dueAt, DateTime.toEpochMillis(at)), inLiveCourse))
        return { count: rows[0]?.count ?? 0, latest: utcOption(rows[0]?.latest ?? null) }
      })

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

      return ProjectionStore.of({ persist, replace, load, forgetCourse, nextDueAt, dueBy, view })
    })
  )
}
