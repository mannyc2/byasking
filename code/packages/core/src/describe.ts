// The words an agent reads when a call fails: `<what>. <why>. Fix: <step>`.
type Tagged = { readonly _tag: string } & Record<string, unknown>

const list = (xs: unknown): string => (Array.isArray(xs) ? xs.join("; ") : String(xs))

export const describe = (failure: { readonly _tag: string }): string => {
  const e = failure as Tagged
  switch (e._tag) {
    case "UnknownSkill":
      return `No skill "${e.skillId}" in this course. Skill ids come from the course's map. Fix: call get_course and use one of its skill ids.`
    case "UnknownCourse":
      return `No course "${e.courseId}" for this learner. Course ids come from list_courses. Fix: call list_courses, or create_course first.`
    case "LevelChangeNotEarned":
      return `The raise isn't earned yet. Still missing: ${list(e.missing)}. Fix: record those checks with record_check, then ask again.`
    case "StaleLevel":
      return `The level changed since you read it; it is now ${e.current}. Another agent or the learner moved it. Fix: decide again from level ${e.current} and send that as expectedLevel.`
    case "IdempotencyConflict":
      return `eventId ${e.key} was already used with different arguments. An eventId names one write. Fix: send a new eventId for a new write; reuse one only to retry the same call.`
    case "TextRejected":
      return `${e.field} was refused: ${e.reason}. Stored text is plain, short and descriptive. Fix: rewrite ${e.field} as plain text within its limit.`
    case "RateLimited":
      return `Retry in ${e.retryInSeconds} s. This learner's write rate limit was reached. Fix: wait ${e.retryInSeconds} seconds, then retry with the same eventId.`
    case "QuotaExceeded":
      return `The ${e.quota} quota of ${e.limit} is used up. Quotas keep one learner's store bounded. Fix: ask the learner to archive or delete old courses.`
    case "SessionClosed":
      return `Session ${e.session} isn't open. It ended or was never started here. Fix: call start_session and use its sessionId.`
    case "CoursePinned":
      return `This course is already enrolled at version ${e.pinned}. A course's map changes only through a new version. Fix: use the existing course, or pick a new courseId.`
    case "InvalidSkillMap":
      return `The skill map isn't valid: ${list(e.problems)}. Skills need unique ids and prerequisites that exist, with no cycles. Fix: correct the map and send it again with a new eventId.`
    case "BeatRejected":
      return `The beat wasn't shown: ${list(e.problems)}. The server checks every beat before the learner sees it. Fix: correct each problem and call show_beat again with a new eventId.`
    case "NoBeatShowing":
      return `Beat ${e.beatId} isn't showing in this session. read_answer reads answers to beats shown with show_beat in the same session. Fix: use the beatId show_beat returned, or show the beat first.`
    case "AnswerRejected":
      return `The answer wasn't taken: ${e.reason}. Fix: ${e.reason}.`
    default:
      return `The call failed with ${e._tag}. This isn't an error the tool expects. Fix: retry once; if it fails again, tell the learner.`
  }
}
