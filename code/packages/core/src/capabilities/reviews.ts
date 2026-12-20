import { Layer, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, SkillId } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { DATA_NOTE, DueReviews, SkillHistory } from "../views.ts"

const upTo = (maximum: number) => Schema.Int.check(Schema.isBetween({ minimum: 1, maximum }))

export const GetDueReviews = Schema.Struct({
  courseId: Schema.optional(CourseId),
  limit: Schema.optional(upTo(100))
})
export type GetDueReviews = typeof GetDueReviews.Type

export const getDueReviews = defineContract("get_due_reviews", {
  description:
    "Skills due for review now, then the rest due today, oldest first, and when the next review comes after those " +
    `due now. Leave courseId out for every course. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: GetDueReviews,
  output: DueReviews,
  errors: [Declared.UnknownCourse],
  annotations: { title: "Get due reviews", readOnly: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "GET", path: "/api/reviews/due" },
  mcp: { exposed: true }
})

export const GetSkillHistory = Schema.Struct({
  courseId: CourseId,
  skillId: SkillId,
  limit: Schema.optional(upTo(50)),
  before: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
})
export type GetSkillHistory = typeof GetSkillHistory.Type

export const getSkillHistory = defineContract("get_skill_history", {
  description:
    "A skill's checks and level changes, newest first, a page at a time. Send nextBefore as before for the " +
    `next page of checks. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: GetSkillHistory,
  output: SkillHistory,
  errors: [Declared.UnknownCourse, Declared.UnknownSkill],
  annotations: { title: "Get a skill's history", readOnly: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "GET", path: "/api/skills/history" },
  mcp: { exposed: true }
})

export const Reviews = Layer.mergeAll(
  getDueReviews.layer((input) => LearnerStore.use((store) => store.getDueReviews(input))),
  getSkillHistory.layer((input) => LearnerStore.use((store) => store.getSkillHistory(input)))
)
