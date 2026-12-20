import { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import type { CourseView } from "@tutor/core/views"
import { CourseId, Level, levelMeanings, SkillId } from "@tutor/domain"
import { MISCONCEPTIONS_EMPTY, type RaiseLevelState } from "@tutor/ui/dashboard/logic"
import { LevelLadder, Misconceptions, RaiseLevel as RaiseBox, RetentionCurve } from "@tutor/ui/dashboard/tui"
import { EmptyState, Section } from "@tutor/ui/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { ScreenKeys } from "../keys.ts"
import { RaiseOutcome } from "../api.ts"
import { GetCourse, GetSkillHistory } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { misconceptionsOf, nextLevel, requirementsOf, retentionOf } from "../views/skill.ts"
import { RaiseLevel } from "../writes.ts"
import { Evidence } from "./Evidence.ts"
import { Failure, isBroken, Loading, Problem, Screen } from "./parts.ts"

const Raise = Schema.TaggedUnion({
  Idle: {},
  Requesting: {},
  Refused: { to: Level, missing: Schema.Array(Schema.String) },
  Raised: { to: Level },
  Stale: {}
})

const Message = UiSchema.TaggedEnum({
  PressedRaise: {},
  Answered: { outcome: RaiseOutcome },
  FailedRaise: {},
  PressedReload: {},
  PressedRetry: {},
  OpenedMenu: { item: Schema.String, open: Schema.Boolean },
  OpenedDetails: { item: Schema.String, open: Schema.Boolean },
  PickedAction: { item: Schema.String, action: Schema.String }
})

const ReadAgain = Command.make("ReadSkillAgain", {}, () =>
  Effect.as(Effect.all([GetCourse.invalidate(), GetSkillHistory.invalidate()]), Component.noop)
)

/** The skill in the course the screen reads, once it has. */
const skillOf = (queries: { readonly course: AsyncResult.AsyncResult<CourseView, unknown> }, skillId: SkillId) =>
  Option.flatMapNullishOr(AsyncResult.value(queries.course), ({ skills }) =>
    skills.find((skill) => skill.skillId === skillId)
  )

const raiseState = (raise: typeof Raise.Type): RaiseLevelState =>
  raise._tag === "Refused"
    ? { _tag: "Refused", missing: { to: raise.to, requirements: requirementsOf(raise.missing) } }
    : raise

const DISPUTED =
  "Noted. The tutor records what trips you up, so tell your agent about it at the start of your next session."

/** One skill: its level and how to raise it, how well it's remembered, what trips the learner up, and the checks. */
export const SkillScreen = OpenTui.component({
  name: "SkillScreen",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    raise: Raise,
    /** The request didn't get an answer. */
    failed: Schema.Boolean,
    menuOpen: Schema.NullOr(Schema.String),
    detailsOpen: Schema.NullOr(Schema.String),
    /** A misconception the learner disputed, which their agent hears about. */
    disputed: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
}).make({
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
            onSuccess: (outcome) => Message.Answered({ outcome }),
            onFailure: () => Message.FailedRaise()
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
  },
  view: (h, model) => {
    const { courseId, now, skillId } = h.props
    const { course, history } = h.queries
    const broken = isBroken(course) ? course : isBroken(history) ? history : undefined
    if (broken !== undefined) {
      const { cause, waiting } = broken
      const away = { label: "Course", href: TuiRoute.Course.href({ params: { courseId } }) }
      const retry = { onRetry: Message.PressedRetry(), retrying: waiting }
      return Screen(h, "Skill", Failure(h, { ...retry, cause, what: "this skill", away }))
    }
    const read = Option.all({ course: AsyncResult.value(course), history: AsyncResult.value(history) })
    if (Option.isNone(read)) return Screen(h, "Skill", Loading(h, "Loading this skill.", 8))
    const found = skillOf(h.queries, skillId)
    if (Option.isNone(found)) {
      const body = "It may have been taken out of the course's map."
      return Screen(h, "Skill", EmptyState(h, { title: "This skill isn't in the course", body }))
    }
    const skill = found.value
    const { level, name } = skill
    const raise = raiseState(model.raise)
    const checks = read.value.history
    const items = misconceptionsOf(skill, checks)
    return Screen(h, { title: name, description: `Level ${level}: ${levelMeanings[level]}.` }, [
      ScreenKeys(h, "Skill", { r: Message.PressedRaise() }),
      Section(
        h,
        { title: "Level" },
        Stack(h, { gap: 4 }).children(
          LevelLadder(h, {
            skill: name,
            level,
            ...(raise._tag === "Refused" ? { next: raise.missing.requirements } : {})
          }),
          RaiseBox(h, {
            skill: name,
            level,
            state: raise,
            onRequest: Message.PressedRaise(),
            onReload: Message.PressedReload()
          }),
          Problem(h, model.failed ? "The tutor didn't answer, so the level is as it was. Try again." : null)
        )
      ),
      Section(
        h,
        { title: "Remembering it" },
        RetentionCurve(h, { skill: name, now, state: retentionOf(skill, checks, now) })
      ),
      Section(
        h,
        { title: "What trips you up" },
        items.length === 0
          ? EmptyState(h, { ...MISCONCEPTIONS_EMPTY, level: 3 })
          : Stack(h, { gap: 4 }).children(
              Misconceptions(h, {
                key: "misconceptions",
                label: `Misconceptions in ${name}`,
                now,
                items,
                detailsOpen: model.detailsOpen,
                onDetails: (item, open) => Message.OpenedDetails({ item, open }),
                menuOpen: model.menuOpen,
                onMenu: (item, open) => Message.OpenedMenu({ item, open }),
                onPick: (item, action) => Message.PickedAction({ item, action })
              }),
              model.disputed !== null && Text(h).attr("role", "status").children(DISPUTED)
            )
      ),
      Section(
        h,
        { title: "Checks" },
        Evidence(h, { key: `evidence:${courseId}:${skillId}`, props: { courseId, skillId, skill: name, now } })
      )
    ])
  }
})
