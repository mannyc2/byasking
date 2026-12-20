/** A course's skills as the map draws them: where the learner is in each, and the order they build on each other. */
import type { CourseView, SkillView } from "@tutor/core/views"
import { levelMeanings } from "@tutor/domain"
import type { MapEdge, MapSkill, SkillState } from "@tutor/ui/dashboard/logic"
import { DateTime } from "effect"
import { IosRoute } from "../../routes.ts"

const TOP = levelMeanings.length - 1
/** A prerequisite counts as learned from the level where it's used unaided. */
const LEARNED = 3

/** Where the learner is in one skill, as the map draws it. */
export const skillState = (skill: SkillView, skills: ReadonlyArray<SkillView>, now: DateTime.DateTime): SkillState => {
  if (skill.level >= TOP) return "mastered"
  if (skill.dueAt !== null && DateTime.isLessThanOrEqualTo(skill.dueAt, now)) return "due"
  const needs = skills.filter(({ skillId }) => skill.prerequisites.includes(skillId))
  return skill.level === 0 && needs.some(({ level }) => level < LEARNED) ? "locked" : "in_progress"
}

export const courseMap = (
  course: CourseView,
  now: DateTime.DateTime
): { readonly skills: ReadonlyArray<MapSkill>; readonly edges: ReadonlyArray<MapEdge> } => ({
  skills: course.skills.map((skill) => ({
    key: skill.skillId,
    name: skill.name,
    href: IosRoute.Skill.href({ params: { courseId: course.courseId, skillId: skill.skillId } }),
    state: skillState(skill, course.skills, now),
    level: skill.level,
    due: skill.dueAt
  })),
  edges: course.skills.flatMap(({ prerequisites, skillId }) => prerequisites.map((from) => ({ from, to: skillId })))
})

/** How many of the course's skills are due now, for the header's words. */
export const dueCount = (course: CourseView, now: DateTime.DateTime) =>
  course.skills.filter((skill) => skillState(skill, course.skills, now) === "due").length
