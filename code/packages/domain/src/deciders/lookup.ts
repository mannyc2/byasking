import { HashMap, Result } from "effect"
import { SessionClosed, UnknownSkill } from "../errors.ts"
import type { SessionHandle, SkillId } from "../ids.ts"
import { findSkill, type LearnerProjection, type OpenSession, type SkillState } from "../projection.ts"

export const openSession = (
  state: LearnerProjection,
  session: SessionHandle
): Result.Result<OpenSession, SessionClosed> =>
  Result.fromOption(HashMap.get(state.sessions, session), () => new SessionClosed({ session }))

/** A skill of the course a session is tutoring. */
export const skillInSession = (
  state: LearnerProjection,
  session: OpenSession,
  skillId: SkillId
): Result.Result<SkillState, UnknownSkill> =>
  Result.fromOption(findSkill(state, session.courseId, skillId), () => new UnknownSkill({ skillId }))

/** A skill by the handle of an open session. */
export const sessionSkill = (
  state: LearnerProjection,
  session: SessionHandle,
  skillId: SkillId
): Result.Result<SkillState, SessionClosed | UnknownSkill> =>
  Result.flatMap(openSession(state, session), (open) => skillInSession(state, open, skillId))
