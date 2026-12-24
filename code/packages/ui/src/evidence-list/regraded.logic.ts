/**
 * The grades a learner changed while a list of checks was open. The server never edits a check: a correction takes it
 * out and records it again under a new id. The list keeps the one row the learner changed, and their next change to it,
 * or its removal, has to name the newest id.
 */
import { Outcome } from "@tutor/domain"
import { Schema } from "effect"
import type { CheckStatus, EvidenceCheck } from "./evidence-list.logic.ts"

/** By the id of the row the learner changed. */
export const Regraded = Schema.Record(
  Schema.String,
  Schema.Struct({
    /** The ids it was recorded under since, the newest last. */
    ids: Schema.Array(Schema.String),
    /** The learner's grade, or null once they put the agent's back. */
    own: Schema.NullOr(Schema.Struct({ to: Outcome, at: Schema.DateTimeUtc }))
  })
)
export type Regraded = typeof Regraded.Type

/** The id the server knows a row's check by now. */
export const currentId = (regraded: Regraded, row: string): string => regraded[row]?.ids.at(-1) ?? row

/** After one more change to a row, which the server recorded as `id`. */
export const regrade = (regraded: Regraded, row: string, id: string, own: Regraded[string]["own"]): Regraded => ({
  ...regraded,
  // The same grade again changes nothing, and the check keeps its id.
  [row]: { ids: [...(regraded[row]?.ids ?? []), id].filter((it) => it !== row), own }
})

/** The checks with one row for each the learner changed, which shows both grades. */
export const withRegraded = (
  checks: ReadonlyArray<EvidenceCheck>,
  regraded: Regraded
): ReadonlyArray<EvidenceCheck> => {
  const recordedAgain = new Set(Object.values(regraded).flatMap(({ ids }) => ids))
  return checks.flatMap((check) => {
    if (recordedAgain.has(check.key)) return []
    const change = regraded[check.key]
    if (change === undefined) return [check]
    const newest = checks.find(({ key }) => key === currentId(regraded, check.key))
    if (newest?.status._tag === "Voided") return [{ ...check, status: newest.status }]
    const status: CheckStatus = change.own === null ? { _tag: "Recorded" } : { _tag: "Corrected", ...change.own }
    return [{ ...check, status }]
  })
}
