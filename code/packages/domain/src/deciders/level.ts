import { Result } from "effect"
import type { Level } from "../check.ts"
import { LevelChangeNotEarned, type SessionClosed, StaleLevel, type UnknownSkill } from "../errors.ts"
import type { TutorEvent } from "../events.ts"
import type { SessionHandle, SkillId } from "../ids.ts"
import { defaultMasteryRules, type MasteryRules } from "../policy.ts"
import { assessRaise, type LearnerProjection } from "../projection.ts"
import { openSession, skillInSession } from "./lookup.ts"

export interface ChangeLevel {
  readonly session: SessionHandle
  readonly skillId: SkillId
  /** The level the caller last saw. */
  readonly expectedLevel: Level
  readonly to: Level
  /** yyyy-mm-dd in the learner's local time zone */
  readonly today: string
}

/** Moves a skill up one earned level, or down any amount. Asking for the level it already has changes nothing. */
export const decideLevelChange = (
  state: LearnerProjection,
  command: ChangeLevel,
  rules: MasteryRules = defaultMasteryRules
): Result.Result<ReadonlyArray<TutorEvent>, SessionClosed | UnknownSkill | StaleLevel | LevelChangeNotEarned> =>
  Result.gen(function* () {
    const { skillId, to } = command
    const open = yield* openSession(state, command.session)
    const skill = yield* skillInSession(state, open, skillId)
    if (skill.level !== command.expectedLevel) {
      return yield* Result.fail(new StaleLevel({ skillId, current: skill.level }))
    }
    if (to === skill.level) return []
    if (to > skill.level) {
      const earned = yield* Result.mapError(
        assessRaise(skill, command.today, rules),
        (missing) => new LevelChangeNotEarned({ skillId, missing })
      )
      if (to > earned) {
        const missing = [`one level at a time: ask for ${earned}`]
        return yield* Result.fail(new LevelChangeNotEarned({ skillId, missing }))
      }
    }
    return [{ _tag: "LevelChanged", courseId: open.courseId, skillId, from: skill.level, to, reason: "requested" }]
  })
