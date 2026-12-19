import { Option, Result } from "effect"
import { UnknownCheck } from "../errors.ts"
import type { CheckRecorded, EventRecord, TutorEvent } from "../events.ts"
import type { EventId } from "../ids.ts"

/** What the log says about one check. */
export interface CheckHistory {
  readonly check: Option.Option<CheckRecorded>
  readonly voided: boolean
}

export const checkHistory = (records: ReadonlyArray<EventRecord>, checkId: EventId): CheckHistory => {
  const events = records.map((r) => r.event)
  return {
    check: Option.fromUndefinedOr(
      events.find((e): e is CheckRecorded => e._tag === "CheckRecorded" && e.checkId === checkId)
    ),
    voided: events.some((e) => e._tag === "CheckVoided" && e.checkId === checkId)
  }
}

/** Takes a check out of the learner's progress. Voiding one twice changes nothing. */
export const decideVoidCheck = (
  history: CheckHistory,
  { checkId }: { readonly checkId: EventId }
): Result.Result<ReadonlyArray<TutorEvent>, UnknownCheck> =>
  Result.map(
    Result.fromOption(history.check, () => new UnknownCheck({ checkId })),
    ({ courseId, skillId }) => (history.voided ? [] : [{ _tag: "CheckVoided", checkId, courseId, skillId }])
  )
