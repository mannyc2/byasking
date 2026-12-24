import { Clock, Effect } from "effect"
import { and, desc, eq, sql } from "drizzle-orm"
import type { CourseStore, ShownLearner } from "@tutor/core/ports/CourseStore"
import { type CourseId, LearnerId, SkillId } from "@tutor/domain"
import type { CourseDb } from "../db/client.ts"
import { courseLearners } from "../db/schema.ts"
import { open } from "./access.ts"

type Store = CourseStore["Service"]

/** Who asked to be shown on a course. Every write is for the learner who asked. */
export const learnerRepo = (courseDb: CourseDb["Service"]) => {
  const { db } = courseDb
  const rowOf = (courseId: CourseId, learnerId: LearnerId) =>
    and(eq(courseLearners.courseId, courseId), eq(courseLearners.learnerId, learnerId))
  return {
    listLearners: Effect.fnUntraced(function* ({ limit, ...seen }: Parameters<Store["listLearners"]>[0]) {
      const { course } = yield* open(courseDb, seen)
      const rows = yield* db
        .select()
        .from(courseLearners)
        .where(eq(courseLearners.courseId, course.courseId))
        .orderBy(
          desc(sql`${courseLearners.learnerId} = ${seen.viewer ?? ""}`),
          desc(courseLearners.updatedAt),
          courseLearners.learnerId
        )
        .limit(limit)
      return rows.map(({ learnedCount, learnerId, name, skillId }): ShownLearner => ({
        learnerId: LearnerId.make(learnerId),
        name,
        skillId: skillId === null ? null : SkillId.make(skillId),
        learned: learnedCount
      }))
    }),
    showLearner: Effect.fnUntraced(function* ({
      courseId,
      learned,
      learnerId,
      name,
      skillId
    }: Parameters<Store["showLearner"]>[0]) {
      yield* open(courseDb, { courseId, viewer: learnerId })
      const now = { name, skillId, learnedCount: learned, updatedAt: yield* Clock.currentTimeMillis }
      yield* db
        .insert(courseLearners)
        .values({ courseId, learnerId, ...now })
        .onConflictDoUpdate({ target: [courseLearners.courseId, courseLearners.learnerId], set: now })
    }),
    hideLearner: ({ courseId, learnerId }: Parameters<Store["hideLearner"]>[0]) =>
      db.delete(courseLearners).where(rowOf(courseId, learnerId)),
    forgetLearner: (learnerId: LearnerId) => db.delete(courseLearners).where(eq(courseLearners.learnerId, learnerId))
  }
}
