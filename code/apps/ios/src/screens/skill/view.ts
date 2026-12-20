/** A skill's record as the dashboard's components draw it: its checks, what tripped the learner up, its forgetting curve. */
import type { SkillHistory, SkillView } from "@tutor/core/views"
import { Level, levelMeanings } from "@tutor/domain"
import type { EvidenceCheck, Misconception, RecallPoint, RetentionState } from "@tutor/ui/dashboard/logic"
import { DateTime } from "effect"
import { checkQuestion, VOIDED_WORDS } from "../../services/history.ts"
import { inWords } from "../parts.ts"

const TOP = levelMeanings.length - 1
const DAY = 24 * 60 * 60 * 1000

/** Newest first, as the lists show them. */
const newestFirst = (checks: SkillHistory["checks"]) =>
  [...checks].sort((a, b) => DateTime.toEpochMillis(b.at) - DateTime.toEpochMillis(a.at))

/** The checks behind a skill's level. Who asked isn't in the record, so it's the learner's agent. */
export const evidenceOf = (history: SkillHistory): ReadonlyArray<EvidenceCheck> =>
  newestFirst(history.checks).map((check) => ({
    key: check.checkId,
    question: checkQuestion(check.kind, check.targetLevel),
    outcome: check.outcome,
    by: "other",
    at: check.at,
    status: check.voided ? { _tag: "Voided", reason: VOIDED_WORDS } : { _tag: "Recorded" }
  }))

/** The ideas that tripped the learner up in a skill: the ones still open, then the ones cleared up. */
export const misconceptionsOf = (skill: SkillView, history: SkillHistory): ReadonlyArray<Misconception> => {
  const checks = newestFirst(history.checks).filter(({ voided }) => !voided)
  const lastSeen = (code: string) =>
    checks.find(({ misconceptions, resolvedMisconceptions }) =>
      [...misconceptions, ...resolvedMisconceptions].includes(code)
    )?.at
  const seen = [...new Set(checks.flatMap(({ misconceptions }) => misconceptions))]
  const resolved = seen.filter((code) => !skill.misconceptions.includes(code))
  const items = [
    ...skill.misconceptions.map((code) => ({ code, status: "open" as const })),
    ...resolved.map((code) => ({ code, status: "resolved" as const }))
  ]
  return items.flatMap(({ code, status }) => {
    const at = lastSeen(code)
    return at === undefined ? [] : [{ key: code, text: inWords(code), status, lastSeen: at, seen: [] }]
  })
}

/** The forgetting curve the scheduler plans by: 90% recall is left when the review comes due. */
const recall = (days: number, stability: number) => (1 + ((19 / 81) * days) / stability) ** -0.5
const POINTS = 40

/** How likely the skill is to be recalled, from the last review on. Empty before the first review. */
export const retentionOf = (skill: SkillView, history: SkillHistory, now: DateTime.DateTime): RetentionState => {
  const last = newestFirst(history.checks).find(({ voided }) => !voided)
  if (last === undefined || skill.dueAt === null) return { _tag: "Empty" }
  const nowAt = DateTime.toEpochMillis(now)
  const from = (DateTime.toEpochMillis(last.at) - nowAt) / DAY
  const due = (DateTime.toEpochMillis(skill.dueAt) - nowAt) / DAY
  const stability = Math.max(due - from, 0.1)
  const to = Math.max(due, 0) + stability / 2
  const points: Array<RecallPoint> = Array.from({ length: POINTS + 1 }, (_, i) => {
    const day = from + ((to - from) * i) / POINTS
    return { day, recall: recall(day - from, stability) }
  })
  return { _tag: "Ready", points, next: skill.dueAt }
}

/** The level asked for next, one above the current. `undefined` at the top. */
export const nextLevel = (level: Level): Level | undefined => (level >= TOP ? undefined : Level.make(level + 1))

/** What a refusal said was missing, as the checklist shows it. */
export const requirementsOf = (missing: ReadonlyArray<string>) => missing.map((words) => ({ words, met: false }))
