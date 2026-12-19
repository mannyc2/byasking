import { Result } from "effect"
import { type SessionClosed, TextRejected, type UnknownSkill } from "../errors.ts"
import type { CheckRecorded, TutorEvent } from "../events.ts"
import { isTimeZone } from "../policy.ts"
import type { LearnerProjection } from "../projection.ts"
import { openSession, skillInSession } from "./lookup.ts"

/** A graded answer. Its course comes from the session, never from the caller. */
export type RecordCheck = Omit<CheckRecorded, "_tag" | "courseId">

export const decideCheck = (
  state: LearnerProjection,
  command: RecordCheck
): Result.Result<ReadonlyArray<TutorEvent>, SessionClosed | UnknownSkill | TextRejected> =>
  Result.gen(function* () {
    const open = yield* openSession(state, command.session)
    yield* skillInSession(state, open, command.skillId)
    if (command.timeZone !== null && !isTimeZone(command.timeZone)) {
      return yield* Result.fail(
        new TextRejected({ field: "timeZone", reason: "it isn't an IANA time zone such as Europe/Paris" })
      )
    }
    return [{ ...command, _tag: "CheckRecorded", courseId: open.courseId }]
  })
