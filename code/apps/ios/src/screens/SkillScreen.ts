/**
 * One skill: its level and how to raise it, how well it's remembered, what
 * trips the learner up, and the checks behind it all.
 */
import { Native } from "@effect/ui-native"
import type { CourseView } from "@tutor/core/views"
import { Stack, Text } from "@tutor/design-system/native"
import { CourseId, Level, levelMeanings, SkillId } from "@tutor/domain"
import { MISCONCEPTIONS_EMPTY, type RaiseLevelState } from "@tutor/ui/dashboard/logic"
import { LevelLadder, Misconceptions, RaiseLevel as RaiseLevelBox, RetentionCurve } from "@tutor/ui/dashboard/native"
import { EmptyState, Section } from "@tutor/ui/native"
import { Effect, Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { type HapticKind, PlayHaptic } from "../services/haptics.ts"
import { RaiseLevel, RaiseOutcome } from "../services/levels.ts"
import { GetCourse, GetSkillHistory, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { BackTo, backTo } from "./skill/backTo.ts"
import { Evidence } from "./skill/Evidence.ts"
import { misconceptionsOf, nextLevel, requirementsOf, retentionOf } from "./skill/view.ts"

const Raise = Schema.TaggedUnion({
  Idle: {},
  Requesting: {},
  Refused: { to: Level, missing: Schema.Array(Schema.String) },
  Raised: { to: Level },
  Stale: {}
})

const SkillMessage = UiSchema.TaggedEnum({
  PressedRaise: {},
  Answered: { outcome: RaiseOutcome },
  FailedRaise: {},
  PressedReload: {},
  PressedRetry: {},
  PulledRefresh: {},
  Refreshed: {},
  PressedBack: {},
  OpenedMenu: { item: Schema.String, open: Schema.Boolean },
  OpenedDetails: { item: Schema.String, open: Schema.Boolean },
  PickedAction: { item: Schema.String, action: Schema.String }
})

const SkillModel = Schema.Struct({
  raise: Raise,
  /** The request didn't get an answer. */
  failed: Schema.Boolean,
  /** The learner pulled to refresh, and the reads haven't been asked again yet. */
  refreshing: Schema.Boolean,
  menuOpen: Schema.NullOr(Schema.String),
  detailsOpen: Schema.NullOr(Schema.String),
  /** A misconception the learner disputed, which their agent hears about. */
  disputed: Schema.NullOr(Schema.String)
})

const readAgain = Effect.all([GetCourse.invalidate(), GetSkillHistory.invalidate()])
const ReadAgain = Command.make("ReadSkillAgain", {}, () => Effect.as(readAgain, Component.noop))
const Refresh = Command.make("RefreshSkill", {}, () => Effect.as(readAgain, SkillMessage.Refreshed()))

const felt = (kind: HapticKind) => PlayHaptic.make({ kind }).pipe(Command.asNoop)

const SkillDefinition = Native.component({
  name: "SkillScreen",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: SkillModel,
  message: SkillMessage,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
})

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

const answered = SkillDefinition.update(($, message) => {
  if (message._tag !== "Answered") return $.model
  const { outcome } = message
  switch (outcome._tag) {
    case "Raised":
      return $.evolve({ raise: Raise.cases.Raised.make({ to: outcome.to }) }).run(felt("success"))
    case "Stale":
      return $.evolve({ raise: Raise.cases.Stale.make({}) }).run(felt("warning"))
    case "NotEarned": {
      const skill = skillOf($.queries, $.props.skillId)
      const to = Option.isSome(skill) ? nextLevel(skill.value.level) : undefined
      const raise =
        to === undefined ? Raise.cases.Idle.make({}) : Raise.cases.Refused.make({ to, missing: outcome.missing })
      return $.evolve({ raise }).run(felt("warning"))
    }
  }
})

export const SkillScreen = SkillDefinition.make({
  init: () => ({
    raise: Raise.cases.Idle.make({}),
    failed: false,
    refreshing: false,
    menuOpen: null,
    detailsOpen: null,
    disputed: null
  }),
  update: {
    PressedRaise: ($) => {
      const skill = skillOf($.queries, $.props.skillId)
      if (Option.isNone(skill) || $.model.raise._tag === "Requesting") return $.model
      const { courseId, skillId } = $.props
      return $.evolve({ raise: Raise.cases.Requesting.make({}), failed: false }).run(
        RaiseLevel.make({ courseId, skillId, expectedLevel: skill.value.level }).pipe(
          Command.match({
            onSuccess: (outcome) => SkillMessage.Answered({ outcome }),
            onFailure: () => SkillMessage.FailedRaise()
          })
        )
      )
    },
    Answered: answered,
    FailedRaise: ($) => $.evolve({ raise: Raise.cases.Idle.make({}), failed: true }).run(felt("error")),
    PressedReload: ($) => $.evolve({ raise: Raise.cases.Idle.make({}) }).run(ReadAgain.make()),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    PulledRefresh: ($) => $.evolve({ refreshing: true }).run(Refresh.make()),
    Refreshed: ($) => $.evolve({ refreshing: false }),
    PressedBack: ($) => $.run(backTo(IosRoute.Course({ params: { courseId: $.props.courseId } }))),
    OpenedMenu: ($, { item, open }) => $.evolve({ menuOpen: open ? item : null }),
    OpenedDetails: ($, { item, open }) => $.evolve({ detailsOpen: open ? item : null }),
    PickedAction: ($, { action, item }) =>
      action === "why" ? $.evolve({ menuOpen: null, detailsOpen: item }) : $.evolve({ menuOpen: null, disputed: item })
  },
  view: (h, model) => {
    const { courseId, now, skillId } = h.props
    const { course, history } = h.queries
    const courseTitle = AsyncResult.isSuccess(course) ? course.value.title : "Course"
    const frame = { onBack: SkillMessage.PressedBack(), backLabel: courseTitle }
    const broken = AsyncResult.isFailure(course) ? course : AsyncResult.isFailure(history) ? history : undefined
    if (broken !== undefined) {
      const away = { label: "The course", href: IosRoute.Course.href({ params: { courseId } }) }
      return Screen(h, { header: "Skill", ...frame })(
        Failure(h, {
          cause: broken.cause,
          what: "this skill",
          onRetry: SkillMessage.PressedRetry(),
          retrying: broken.waiting,
          away
        })
      )
    }
    if (!AsyncResult.isSuccess(course) || !AsyncResult.isSuccess(history) || now === null) {
      return Screen(h, { header: "Skill", ...frame })(Loading(h, "Loading this skill.", 8))
    }
    const skill = skillOf(h.queries, skillId)
    if (Option.isNone(skill)) {
      return Screen(h, { header: "Skill", ...frame })(
        EmptyState(h, {
          title: "This skill isn't in the course",
          body: "It may have been taken out of the course's map."
        })
      )
    }
    const { level, name } = skill.value
    const raise = raiseState(model.raise)
    const items = misconceptionsOf(skill.value, history.value)
    const header = { title: name, description: `Level ${level}: ${levelMeanings[level]}.` }
    const refresh = { refreshing: model.refreshing, onRefresh: SkillMessage.PulledRefresh() }
    return Screen(h, { header, ...frame, refresh })(
      Section(
        h,
        { title: "Level" },
        Stack(h, { gap: 4 }).children(
          LevelLadder(h, {
            skill: name,
            level,
            ...(raise._tag === "Refused" ? { next: raise.missing.requirements } : {})
          }),
          RaiseLevelBox(h, {
            skill: name,
            level,
            state: raise,
            onRequest: SkillMessage.PressedRaise(),
            onReload: SkillMessage.PressedReload()
          }),
          model.failed &&
            Text(h)
              .props({ accessibilityRole: "alert", accessibilityLiveRegion: "polite" })
              .children("The tutor didn't answer, so the level is as it was. Try again.")
        )
      ),
      Section(
        h,
        { title: "Remembering it" },
        RetentionCurve(h, { skill: name, now, state: retentionOf(skill.value, history.value, now) })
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
                onDetails: (item, open) => SkillMessage.OpenedDetails({ item, open }),
                menuOpen: model.menuOpen,
                onMenu: (item, open) => SkillMessage.OpenedMenu({ item, open }),
                onPick: (item, action) => SkillMessage.PickedAction({ item, action })
              }),
              model.disputed !== null && Text(h).props({ accessibilityLiveRegion: "polite" }).children(DISPUTED)
            )
      ),
      Section(
        h,
        { title: "Checks" },
        Evidence(h, { key: `evidence:${courseId}:${skillId}`, props: { courseId, skillId, skill: name, now } })
      )
    )
  }
}).pipe(
  Component.provide(
    Layer.mergeAll(RaiseLevel.layer, PlayHaptic.layer, BackTo.layer).pipe(Layer.provideMerge(ReadsLive))
  )
)
