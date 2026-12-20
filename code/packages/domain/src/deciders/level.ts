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
  /**
   * yyyy-mm-dd in the learner's local time zone. Not read: a raise rests on the skill's evidence alone, so the time a
   * request comes in can't earn one.
   */
  readonly today?: string | undefined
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
      if (rules.raises[skill.level] === undefined) {
        const missing = [`level ${skill.level} is the top`]
        return yield* Result.fail(new LevelChangeNotEarned({ skillId, missing, blocked: "at_top" }))
      }
      const earned = yield* Result.mapError(
        assessRaise(skill, rules),
        (missing) => new LevelChangeNotEarned({ skillId, missing, blocked: "checks_missing" })
      )
      if (to > earned) {
        const missing = [`ask for level ${earned}`]
        return yield* Result.fail(new LevelChangeNotEarned({ skillId, missing, blocked: "skips_a_level" }))
      }
    }
    return [{ _tag: "LevelChanged", courseId: open.courseId, skillId, from: skill.level, to, reason: "requested" }]
  })
