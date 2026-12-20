/** A course's skills, and one skill's record, as the course and skill screens draw them. */
import type { CourseView, SkillHistory, SkillView } from "@tutor/core/views"
import { Level, levelMeanings } from "@tutor/domain"
import type {
  EvidenceCheck,
  MapEdge,
  MapSkill,
  Misconception,
  RecallPoint,
  RetentionState,
  SkillState
} from "@tutor/ui/dashboard/logic"
import { asLabel } from "@tutor/ui/logic"
import { DateTime } from "effect"
import { TuiRoute } from "../routes.ts"
import { checkQuestion, VOIDED_WORDS } from "./history.ts"

/** A misconception's code as people read it: `confuses_area_with_side` becomes "Confuses area with side". */
export const inWords = (code: string) => asLabel(code.replaceAll("_", " "))

const TOP = levelMeanings.length - 1
/** A prerequisite counts as learned from the level where it's used unaided. */
const LEARNED = 3
const DAY = 24 * 60 * 60 * 1000

/** Where the learner is in one skill, as the map draws it. */
const skillState = (skill: SkillView, skills: ReadonlyArray<SkillView>, now: DateTime.DateTime): SkillState => {
  if (skill.level >= TOP) return "mastered"
  if (skill.dueAt !== null && DateTime.isLessThanOrEqualTo(skill.dueAt, now)) return "due"
  const needs = skills.filter(({ skillId }) => skill.prerequisites.includes(skillId))
  return skill.level === 0 && needs.some(({ level }) => level < LEARNED) ? "locked" : "in_progress"
}

/** A course's skills and the order they build on each other. */
export const courseMap = (
  course: CourseView,
  now: DateTime.DateTime
): { readonly skills: ReadonlyArray<MapSkill>; readonly edges: ReadonlyArray<MapEdge> } => ({
  skills: course.skills.map((skill) => ({
    key: skill.skillId,
    name: skill.name,
    href: TuiRoute.Skill.href({ params: { courseId: course.courseId, skillId: skill.skillId } }),
    state: skillState(skill, course.skills, now),
    level: skill.level,
    due: skill.dueAt
  })),
  edges: course.skills.flatMap(({ prerequisites, skillId }) => prerequisites.map((from) => ({ from, to: skillId })))
})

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
