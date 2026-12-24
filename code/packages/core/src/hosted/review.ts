import type { SkillId } from "@tutor/domain"
import { DateTime } from "effect"
import type { CourseView } from "../views.ts"

export interface ReviewAsked {
  /** The skill's name. */
  readonly skill: string
  readonly message: string
}

/**
 * What our own tutor is told when a learner picks a skill to review, so a lesson begins with it. None once it isn't due
 * any more, so a link opened again later asks for nothing.
 */
export const reviewAsked = (
  { skills }: Pick<CourseView, "skills">,
  picked: SkillId,
  now: DateTime.DateTime
): ReviewAsked | undefined => {
  const skill = skills.find(({ skillId }) => skillId === picked)
  if (skill === undefined || skill.dueAt === null || DateTime.isGreaterThan(skill.dueAt, now)) return undefined
  return { skill: skill.name, message: `Review "${skill.name}" with me. It's due.` }
}
