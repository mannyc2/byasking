import { MISCONCEPTIONS_EMPTY } from "@tutor/ui/dashboard/logic"
import type { Tab } from "@tutor/design-system/options"
import { Stack, Tabs, Text } from "@tutor/design-system/web"
import { LevelLadder, Misconceptions, RaiseLevel, RetentionCurve } from "@tutor/ui/dashboard/web"
import { EmptyState, LevelRing, Panel } from "@tutor/ui/web"
import { Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Evidence } from "../services/skill/Evidence.ts"
import { Failure, Loading, Screen, rootServed } from "./parts.ts"
import { ReadsLive } from "../services/live.ts"
import { LevelsLive } from "@tutor/client/courses"
import { DISPUTED, RAISE_FAILED, SKILL_GONE, SkillLogic, SkillMessage, skillOf, skillParts } from "@tutor/client/skill"

/** The page's three views of a skill: where it stands and how well it's kept, the checks, and what trips it up. */
const SkillTab = Schema.Literals(["overview", "checks", "misconceptions"])
type SkillTab = typeof SkillTab.Type

const skillTabs = (misconceptions: number): ReadonlyArray<Tab<SkillTab>> => [
  { value: "overview", label: "Overview", icon: "target" },
  { value: "checks", label: "Checks", icon: "check" },
  {
    value: "misconceptions",
    label: "Misconceptions",
    icon: "notice",
    count: misconceptions === 0 ? undefined : misconceptions
  }
]

const TabMessage = UiSchema.TaggedEnum({ PickedTab: { tab: SkillTab } })

/** One skill: its level and how to raise it, how well it's remembered, what trips the learner up, and the checks. */
export const SkillPage = Html.component(SkillLogic, {
  message: TabMessage,
  model: Schema.Struct({ tab: SkillTab })
})
  .make({
    init: () => ({ tab: "overview" }),
    update: { PickedTab: ($, { tab }) => $.evolve({ tab, menuOpen: null }) },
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
        return Screen(h, { title: "Skill", back })(EmptyState(h, SKILL_GONE))
      }
      const { level, name } = skill.value
      const parts = skillParts(model, skill.value, history.value, now)
      const { items } = parts.misconceptions
      const overview = h.div.class("w-split").children(
        Panel(h, { title: "Level" }, LevelLadder(h, parts.ladder), {
          lead: LevelRing(h, { skill: name, level }),
          foot: Stack(h, { gap: 3 }).children(
            RaiseLevel(h, parts.raise),
            model.failed && Text(h).attr("role", "alert").children(RAISE_FAILED)
          )
        }),
        Panel(h, { title: "Remembering it" }, RetentionCurve(h, parts.curve))
      )
      const misconceptions =
        items.length === 0
          ? EmptyState(h, { ...MISCONCEPTIONS_EMPTY, level: 3 })
          : Stack(h, { gap: 4 }).children(
              Misconceptions(h, parts.misconceptions),
              model.disputed !== null && Text(h).attr("role", "status").children(DISPUTED)
            )
      // The checks are a component of their own, with their own services.
      const checks = rootServed(
        Evidence(h, { key: `evidence:${courseId}:${skillId}`, props: { courseId, skillId, skill: name, now } })
      )
      return Screen(h, { ...parts.heading, back })(
        Tabs(
          h,
          {
            key: "skill",
            label: name,
            value: model.tab,
            tabs: skillTabs(items.filter(({ status }) => status === "open").length),
            onPick: (tab) => TabMessage.PickedTab({ tab })
          },
          model.tab === "overview" ? overview : model.tab === "checks" ? checks : misconceptions
        )
      )
    }
  })
  .pipe(Component.provide(LevelsLive.pipe(Layer.provideMerge(ReadsLive))))
