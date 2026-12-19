import { HashMap, Option, Result } from "effect"
import { Level } from "../check.ts"
import { CoursePinned, InvalidSkillMap } from "../errors.ts"
import type { SkillSeed, TutorEvent } from "../events.ts"
import { type CourseId, CourseVersion } from "../ids.ts"
import type { LearnerProjection } from "../projection.ts"
import { validateSkillMap } from "../skillMap.ts"

export interface SkillPlacement extends SkillSeed {
  /** A starting level from a diagnostic. */
  readonly placement?: Level | undefined
}

export interface Enroll {
  readonly courseId: CourseId
  readonly title: string
  readonly skills: ReadonlyArray<SkillPlacement>
}

/** Every course starts here. */
export const FIRST_VERSION = CourseVersion.make(1)

/** Enrols a learner in a new course, with a level change for each skill a diagnostic placed above zero. */
export const decideEnroll = (
  state: LearnerProjection,
  command: Enroll
): Result.Result<ReadonlyArray<TutorEvent>, CoursePinned | InvalidSkillMap> => {
  const { courseId, skills, title } = command
  const existing = HashMap.get(state.courses, courseId)
  if (Option.isSome(existing)) return Result.fail(new CoursePinned({ courseId, pinned: existing.value.version }))
  const problems = validateSkillMap(skills)
  if (problems.length > 0) return Result.fail(new InvalidSkillMap({ problems }))

  const from = Level.make(0)
  return Result.succeed([
    {
      _tag: "Enrolled",
      courseId,
      title,
      version: FIRST_VERSION,
      skills: skills.map(({ id, name, prerequisites }) => ({ id, name, prerequisites }))
    },
    ...skills.flatMap(({ id, placement }): ReadonlyArray<TutorEvent> =>
      placement === undefined || placement === from
        ? []
        : [{ _tag: "LevelChanged", courseId, skillId: id, from, to: placement, reason: "placement" }]
    )
  ])
}
