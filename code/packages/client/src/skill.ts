/** A course's skills, and one skill's record, as the course and skill screens draw them. */
import { checkQuestion, VOIDED_WORDS } from "@tutor/core/learner/history"
import type { CourseView, SkillHistory, SkillView } from "@tutor/core/views"
import { CourseId, Level, levelMeanings, SkillId } from "@tutor/domain"
import type {
  EvidenceCheck,
  MapEdge,
  MapSkill,
  Misconception,
  RaiseLevelState,
  RecallPoint,
  RetentionState,
  SkillState
} from "@tutor/ui/dashboard/logic"
import { asLabel } from "@tutor/ui/logic"
import { DateTime, Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { RaiseLevel, RaiseOutcome } from "./courses.ts"
import { GetCourse, GetSkillHistory } from "./reads.ts"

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

const openState = (state: SkillState, next: boolean): SkillState => (next && state === "locked" ? "in_progress" : state)

/** A course's skills and the order they build on each other. The one the tutor teaches next is never locked. */
export const courseMap = (
  course: CourseView,
  now: DateTime.DateTime,
  skillHref: (ids: { readonly courseId: CourseId; readonly skillId: SkillId }) => string
): { readonly skills: ReadonlyArray<MapSkill>; readonly edges: ReadonlyArray<MapEdge> } => ({
  skills: course.skills.map((skill) => ({
    key: skill.skillId,
    name: skill.name,
    href: skillHref({ courseId: course.courseId, skillId: skill.skillId }),
    state: openState(skillState(skill, course.skills, now), course.nextSkill?.skillId === skill.skillId),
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
const misconceptionsOf = (skill: SkillView, history: SkillHistory): ReadonlyArray<Misconception> => {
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
const retentionOf = (skill: SkillView, history: SkillHistory, now: DateTime.DateTime): RetentionState => {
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
const nextLevel = (level: Level): Level | undefined => (level >= TOP ? undefined : Level.make(level + 1))

/** What a refusal said was missing, as the checklist shows it. */
const requirementsOf = (missing: ReadonlyArray<string>) => missing.map((words) => ({ words, met: false }))

const Raise = Schema.TaggedUnion({
  Idle: {},
  Requesting: {},
  Refused: { to: Level, missing: Schema.Array(Schema.String) },
  Raised: { to: Level },
  Stale: {}
})

export const SkillMessage = UiSchema.TaggedEnum({
  PressedRaise: {},
  Answered: { outcome: RaiseOutcome },
  FailedRaise: {},
  PressedReload: {},
  PressedRetry: {},
  OpenedMenu: { item: Schema.String, open: Schema.Boolean },
  OpenedDetails: { item: Schema.String, open: Schema.Boolean },
  PickedAction: { item: Schema.String, action: Schema.String }
})

const SkillModel = Schema.Struct({
  raise: Raise,
  /** The request didn't get an answer. */
  failed: Schema.Boolean,
  menuOpen: Schema.NullOr(Schema.String),
  detailsOpen: Schema.NullOr(Schema.String),
  /** A misconception the learner disputed, which their agent hears about. */
  disputed: Schema.NullOr(Schema.String)
})

const ReadAgain = Command.make("ReadSkillAgain", {}, () =>
  Effect.as(Effect.all([GetCourse.invalidate(), GetSkillHistory.invalidate()]), Component.noop)
)

/** The skill in the course the screen reads, once it has. */
export const skillOf = (queries: { readonly course: AsyncResult.AsyncResult<CourseView, unknown> }, skillId: SkillId) =>
  Option.flatMapNullishOr(AsyncResult.value(queries.course), ({ skills }) =>
    skills.find((skill) => skill.skillId === skillId)
  )

/** One skill's screen without its view: raising the level, and the list of what trips the learner up. */
export const SkillLogic = Component.define({
  name: "SkillScreen",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: SkillModel,
  message: SkillMessage,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
}).logic({
  init: () => ({ raise: Raise.cases.Idle.make({}), failed: false, menuOpen: null, detailsOpen: null, disputed: null }),
  update: {
    PressedRaise: ($) => {
      const { courseId, skillId } = $.props
      const skill = skillOf($.queries, skillId)
      if (Option.isNone(skill) || $.model.raise._tag === "Requesting") return $.model
      if (nextLevel(skill.value.level) === undefined) return $.model
      return $.evolve({ raise: Raise.cases.Requesting.make({}), failed: false }).run(
        RaiseLevel.make({ courseId, skillId, expectedLevel: skill.value.level }).pipe(
          Command.match({
            onSuccess: (outcome) => SkillMessage.Answered({ outcome }),
            onFailure: () => SkillMessage.FailedRaise()
          })
        )
      )
    },
    Answered: ($, { outcome }) => {
      if (outcome._tag === "Raised") return $.evolve({ raise: Raise.cases.Raised.make({ to: outcome.to }) })
      if (outcome._tag === "Stale") return $.evolve({ raise: Raise.cases.Stale.make({}) })
      const skill = Option.getOrUndefined(skillOf($.queries, $.props.skillId))
      const to = skill === undefined ? undefined : nextLevel(skill.level)
      const { missing } = outcome
      return $.evolve({
        raise: to === undefined ? Raise.cases.Idle.make({}) : Raise.cases.Refused.make({ to, missing })
      })
    },
    FailedRaise: ($) => $.evolve({ raise: Raise.cases.Idle.make({}), failed: true }),
    PressedReload: ($) => $.evolve({ raise: Raise.cases.Idle.make({}) }).run(ReadAgain.make()),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    OpenedMenu: ($, { item, open }) => $.evolve({ menuOpen: open ? item : null }),
    OpenedDetails: ($, { item, open }) => $.evolve({ detailsOpen: open ? item : null }),
    PickedAction: ($, { action, item }) =>
      action === "why" ? $.evolve({ menuOpen: null, detailsOpen: item }) : $.evolve({ menuOpen: null, disputed: item })
  }
})

/** Said once a misconception is disputed. */
export const DISPUTED =
  "Noted. The tutor records what trips you up, so tell your agent about it at the start of your next session."
export const RAISE_FAILED = "The tutor didn't answer, so the level is as it was. Try again."
export const SKILL_GONE = {
  title: "This skill isn't in the course",
  body: "It may have been taken out of the course's map."
}

/** What every host's skill screen draws, as the props of the parts that draw it. */
export const skillParts = (
  model: typeof SkillModel.Type,
  record: SkillView,
  history: SkillHistory,
  now: DateTime.Zoned
) => {
  const { level, name: skill } = record
  const { raise } = model
  const state: RaiseLevelState =
    raise._tag === "Refused"
      ? { _tag: "Refused", missing: { to: raise.to, requirements: requirementsOf(raise.missing) } }
      : raise
  return {
    heading: { title: skill, description: `Level ${level}: ${levelMeanings[level]}.` },
    ladder: { skill, level, ...(state._tag === "Refused" ? { next: state.missing.requirements } : {}) },
    raise: { skill, level, state, onRequest: SkillMessage.PressedRaise(), onReload: SkillMessage.PressedReload() },
    curve: { skill, now, state: retentionOf(record, history, now) },
    misconceptions: {
      key: "misconceptions",
      label: `Misconceptions in ${skill}`,
      now,
      items: misconceptionsOf(record, history),
      detailsOpen: model.detailsOpen,
      onDetails: (item: string, open: boolean) => SkillMessage.OpenedDetails({ item, open }),
      menuOpen: model.menuOpen,
      onMenu: (item: string, open: boolean) => SkillMessage.OpenedMenu({ item, open }),
      onPick: (item: string, action: string) => SkillMessage.PickedAction({ item, action })
    }
  }
}
