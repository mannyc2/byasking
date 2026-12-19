import { HashMap, Result } from "effect"
import { type SessionClosed, UnknownCourse, type UnknownSkill } from "../errors.ts"
import type { TutorEvent } from "../events.ts"
import type { CourseId, SessionHandle, SkillId } from "../ids.ts"
import type { LearnerProjection } from "../projection.ts"
import type { ShortPlan } from "../text.ts"
import { openSession, skillInSession } from "./lookup.ts"

export interface StartSession {
  readonly session: SessionHandle
  readonly courseId: CourseId
}

export const decideStartSession = (
  state: LearnerProjection,
  { courseId, session }: StartSession
): Result.Result<ReadonlyArray<TutorEvent>, UnknownCourse> =>
  HashMap.has(state.courses, courseId)
    ? Result.succeed([{ _tag: "SessionStarted", session, courseId }])
    : Result.fail(new UnknownCourse({ courseId }))

export interface EndSession {
  readonly session: SessionHandle
  readonly focusNext: SkillId | null
  readonly nextStep: ShortPlan | null
}

/** Ends an open session. A focus for next time has to be a skill of the session's course. */
export const decideEndSession = (
  state: LearnerProjection,
  { focusNext, nextStep, session }: EndSession
): Result.Result<ReadonlyArray<TutorEvent>, SessionClosed | UnknownSkill> =>
  Result.gen(function* () {
    const open = yield* openSession(state, session)
    if (focusNext !== null) yield* skillInSession(state, open, focusNext)
    return [{ _tag: "SessionEnded", session, courseId: open.courseId, focusNext, nextStep }]
  })
