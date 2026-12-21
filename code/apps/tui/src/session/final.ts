/**
 * Where a course stands with its final check, from the learner's own record. Every skill ready means it's offered;
 * a correct final on every skill means it's passed; the same once more a week or more later means it's mastered.
 */
import type { CourseView } from "@tutor/core/views"
import type { EventRecord, SkillId } from "@tutor/domain"
import { canMarkMastered, delayedFinalDueAt } from "@tutor/domain/deciders/demotion"
import { DateTime, Result } from "effect"

export type FinalStage =
  | { readonly stage: "offered"; readonly questions: number }
  | { readonly stage: "passed"; readonly again: DateTime.Utc }
  | { readonly stage: "mastered" }

/** The moment every skill had a correct final, at or after `from`. Null while one still hasn't. */
const allPassedBy = (
  skills: ReadonlyArray<SkillId>,
  passes: ReadonlyArray<{ readonly skillId: SkillId; readonly at: DateTime.Utc }>,
  from: DateTime.Utc | null
): DateTime.Utc | null => {
  let all: DateTime.Utc | null = null
  for (const skillId of skills) {
    const first = passes
      .filter((pass) => pass.skillId === skillId && (from === null || !DateTime.isLessThan(pass.at, from)))
      .map(({ at }) => at)
      .reduce<DateTime.Utc | null>(
        (earliest, at) => (earliest === null || DateTime.isLessThan(at, earliest) ? at : earliest),
        null
      )
    if (first === null) return null
    all = all === null || DateTime.isGreaterThan(first, all) ? first : all
  }
  return all
}

/** Nothing while some skill isn't ready yet, or the course has none. */
export const finalStageOf = (
  course: CourseView,
  events: ReadonlyArray<EventRecord>,
  now: DateTime.Utc
): FinalStage | null => {
  const skills = course.skills.map(({ skillId }) => skillId)
  if (skills.length === 0) return null
  const voided = new Set(events.flatMap(({ event }) => (event._tag === "CheckVoided" ? [event.checkId] : [])))
  const passes = events.flatMap(({ event, occurredAt }) =>
    event._tag === "CheckRecorded" &&
    event.courseId === course.courseId &&
    event.kind === "final" &&
    event.outcome === "correct" &&
    !voided.has(event.checkId)
      ? [{ skillId: event.skillId, at: occurredAt }]
      : []
  )
  const passedAt = allPassedBy(skills, passes, null)
  if (passedAt === null) return course.nextSkill === null ? { stage: "offered", questions: skills.length } : null
  const again = delayedFinalDueAt(passedAt)
  const kept = allPassedBy(skills, passes, again)
  return Result.isSuccess(canMarkMastered(passedAt, kept, now)) ? { stage: "mastered" } : { stage: "passed", again }
}

/** What the tutor here is asked, to start the final check. */
export const FINAL_ASK = "I'm ready for the final check. Ask me one question on each skill, with no hints."
