import type { CourseView } from "@tutor/core/views"
import { Stack, Tabs, Text } from "@tutor/design-system/web"
import { CourseId, Level, levelMeanings, SkillId } from "@tutor/domain"
import { MISCONCEPTIONS_EMPTY, type RaiseLevelState } from "@tutor/ui/dashboard/logic"
import { LevelLadder, Misconceptions, RaiseLevel as RaiseLevelBox, RetentionCurve } from "@tutor/ui/dashboard/web"
import { EmptyState, Section } from "@tutor/ui/web"
import { Effect, Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { HttpClient } from "effect/http"
import { Command, Component, Head, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { RaiseLevel, RaiseOutcome } from "../services/levels.ts"
import { GetCourse, GetSkillHistory, ReadsLive } from "../services/queries.ts"
import { Evidence } from "../services/skill/Evidence.ts"
import { misconceptionsOf, nextLevel, requirementsOf, retentionOf } from "../services/skillView.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const Raise = Schema.TaggedUnion({
  Idle: {},
  Requesting: {},
  Refused: { to: Level, missing: Schema.Array(Schema.String) },
  Raised: { to: Level },
  Stale: {}
})

/** The page's three views of a skill: where it stands and how well it's kept, the checks, and what trips it up. */
const SkillTab = Schema.Literals(["overview", "checks", "misconceptions"])
type SkillTab = typeof SkillTab.Type

const skillTabs: ReadonlyArray<{ readonly value: SkillTab; readonly label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "checks", label: "Checks" },
  { value: "misconceptions", label: "Misconceptions" }
]

const SkillMessage = UiSchema.TaggedEnum({
  PickedTab: { tab: SkillTab },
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
  tab: SkillTab,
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

const SkillDefinition = Html.component({
  name: "SkillPage",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: SkillModel,
  message: SkillMessage,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
})

/** The skill in the course the page reads, once it has. */
const skillOf = (queries: { readonly course: AsyncResult.AsyncResult<CourseView, unknown> }, skillId: SkillId) =>
  Option.flatMapNullishOr(AsyncResult.value(queries.course), ({ skills }) =>
    skills.find((skill) => skill.skillId === skillId)
  )

const raiseState = (raise: typeof Raise.Type): RaiseLevelState =>
  raise._tag === "Refused"
    ? { _tag: "Refused", missing: { to: raise.to, requirements: requirementsOf(raise.missing) } }
    : raise

/**
 * SAFETY: the checks read and write through the app's HttpClient, which main.ts provides at the root for every page,
 * as Settings' tabs do. The design system's Tabs takes a panel that needs nothing, so the requirement is dropped here
 * and met by the root.
 */
const rootServed = <M>(content: View.Content<M, HttpClient.HttpClient>) => content as unknown as View.Content<M, never>

const DISPUTED =
  "Noted. The tutor records what trips you up, so tell your agent about it at the start of your next session."

/** One skill: its level and how to raise it, how well it's remembered, what trips the learner up, and the checks. */
export const SkillPage = SkillDefinition.make({
  init: () => ({
    tab: "overview",
    raise: Raise.cases.Idle.make({}),
    failed: false,
    menuOpen: null,
    detailsOpen: null,
    disputed: null
  }),
  update: {
    PickedTab: ($, { tab }) => $.evolve({ tab, menuOpen: null }),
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
    Answered: ($, { outcome }) => {
      switch (outcome._tag) {
        case "Raised":
          return $.evolve({ raise: Raise.cases.Raised.make({ to: outcome.to }) })
        case "Stale":
          return $.evolve({ raise: Raise.cases.Stale.make({}) })
        case "NotEarned": {
          const level = Option.match(skillOf($.queries, $.props.skillId), {
            onNone: () => undefined,
            onSome: (skill) => nextLevel(skill.level)
          })
          return level === undefined
            ? $.evolve({ raise: Raise.cases.Idle.make({}) })
            : $.evolve({ raise: Raise.cases.Refused.make({ to: level, missing: outcome.missing }) })
        }
      }
    },
    FailedRaise: ($) => $.evolve({ raise: Raise.cases.Idle.make({}), failed: true }),
    PressedReload: ($) => $.evolve({ raise: Raise.cases.Idle.make({}) }).run(ReadAgain.make()),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    OpenedMenu: ($, { item, open }) => $.evolve({ menuOpen: open ? item : null }),
    OpenedDetails: ($, { item, open }) => $.evolve({ detailsOpen: open ? item : null }),
    PickedAction: ($, { action, item }) =>
      action === "why" ? $.evolve({ menuOpen: null, detailsOpen: item }) : $.evolve({ menuOpen: null, disputed: item })
  },
  head: ({ props, queries }) => [
    Head.title(Option.match(skillOf(queries, props.skillId), { onNone: () => "Skill", onSome: ({ name }) => name }))
  ],
  view: (h, model) => {
    const { courseId, now, skillId } = h.props
    const { course, history } = h.queries
    const here = AppRoute.Skill.href({ params: { courseId, skillId } })
    const courseLink = { label: "Course", href: AppRoute.Course.href({ params: { courseId } }) }
    const broken = AsyncResult.isFailure(course) ? course : AsyncResult.isFailure(history) ? history : undefined
    if (broken !== undefined) {
      const { cause, waiting } = broken
      return Screen(h, { title: "Skill", back: courseLink })(
        Failure(h, {
          cause,
          what: "this skill",
          returnTo: here,
          onRetry: SkillMessage.PressedRetry(),
          retrying: waiting,
          away: courseLink
        })
      )
    }
    const skill = skillOf(h.queries, skillId)
    if (!AsyncResult.isSuccess(course) || !AsyncResult.isSuccess(history) || now === null) {
      return Screen(h, { title: "Skill", back: courseLink })(Loading(h, "Loading this skill.", 8))
    }
    const back = { label: course.value.title, href: courseLink.href }
    if (Option.isNone(skill)) {
      return Screen(h, { title: "Skill", back })(
        EmptyState(h, {
          title: "This skill isn't in the course",
          body: "It may have been taken out of the course's map."
        })
      )
    }
    const { level, name } = skill.value
    const raise = raiseState(model.raise)
    const items = misconceptionsOf(skill.value, history.value)
    const overview = Stack(h, { gap: 8 }).children(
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
            Text(h).attr("role", "alert").children("The tutor didn't answer, so the level is as it was. Try again.")
        )
      ),
      Section(
        h,
        { title: "Remembering it" },
        RetentionCurve(h, { skill: name, now, state: retentionOf(skill.value, history.value, now) })
      )
    )
    const misconceptions =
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
            model.disputed !== null && Text(h).attr("role", "status").children(DISPUTED)
          )
    // The checks are a component of their own, with their own services.
    const checks = rootServed(
      Evidence(h, { key: `evidence:${courseId}:${skillId}`, props: { courseId, skillId, skill: name, now } })
    )
    return Screen(h, { title: name, description: `Level ${level}: ${levelMeanings[level]}.`, back })(
      Tabs(
        h,
        {
          key: "skill",
          label: name,
          value: model.tab,
          tabs: skillTabs,
          onPick: (tab) => SkillMessage.PickedTab({ tab })
        },
        model.tab === "overview" ? overview : model.tab === "checks" ? checks : misconceptions
      )
    )
  }
}).pipe(Component.provide(RaiseLevel.layer.pipe(Layer.provideMerge(ReadsLive))))
