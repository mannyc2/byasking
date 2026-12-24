/**
 * One skill: its level and how to raise it, how well it's remembered, what
 * trips the learner up, and the checks behind it all.
 */
import { MISCONCEPTIONS_EMPTY } from "@tutor/ui/dashboard/logic"
import { Native } from "@effect/ui-native"
import { Stack, Text } from "@tutor/design-system/native"
import { LevelLadder, Misconceptions, RaiseLevel, RetentionCurve } from "@tutor/ui/dashboard/native"
import { EmptyState, Section } from "@tutor/ui/native"
import { Layer, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, UiSchema } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { felt, PlayHaptic } from "../services/haptics.ts"
import { pulled, PullToRefresh } from "../services/refresh.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { BackTo, backTo } from "./skill/backTo.ts"
import { Evidence } from "./skill/Evidence.ts"
import { ReadsLive } from "@tutor/client/reads"
import { LevelsLive } from "@tutor/client/courses"
import { DISPUTED, RAISE_FAILED, SKILL_GONE, SkillLogic, SkillMessage, skillOf, skillParts } from "@tutor/client/skill"

const ScreenMessage = UiSchema.TaggedEnum({ PulledToRefresh: {}, PressedBack: {} })

export const SkillScreen = Native.component(SkillLogic, { message: ScreenMessage })
  .make({
    update: {
      Answered: ($, { outcome }) => $.run(felt(outcome._tag === "Raised" ? "success" : "warning")),
      FailedRaise: ($) => $.run(felt("error")),
      PulledToRefresh: ($) => $.run(pulled("Skill")),
      PressedBack: ($) => $.run(backTo(IosRoute.Course({ params: { courseId: $.props.courseId } })))
    },
    view: (h, model) => {
      const { courseId, now, skillId } = h.props
      const { course, history } = h.queries
      const courseTitle = AsyncResult.isSuccess(course) ? course.value.title : "Course"
      const frame = { onBack: ScreenMessage.PressedBack(), backLabel: courseTitle }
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
        return Screen(h, { header: "Skill", ...frame })(EmptyState(h, SKILL_GONE))
      }
      const parts = skillParts(model, skill.value, history.value, now)
      const refresh = { refreshing: h.isRunning(PullToRefresh), onRefresh: ScreenMessage.PulledToRefresh() }
      return Screen(h, { header: parts.heading, ...frame, refresh })(
        Section(
          h,
          { title: "Level" },
          Stack(h, { gap: 4 }).children(
            LevelLadder(h, parts.ladder),
            RaiseLevel(h, parts.raise),
            model.failed &&
              Text(h).props({ accessibilityRole: "alert", accessibilityLiveRegion: "polite" }).children(RAISE_FAILED)
          )
        ),
        Section(h, { title: "Remembering it" }, RetentionCurve(h, parts.curve)),
        Section(
          h,
          { title: "What trips you up" },
          parts.misconceptions.items.length === 0
            ? EmptyState(h, { ...MISCONCEPTIONS_EMPTY, level: 3 })
            : Stack(h, { gap: 4 }).children(
                Misconceptions(h, parts.misconceptions),
                model.disputed !== null && Text(h).props({ accessibilityLiveRegion: "polite" }).children(DISPUTED)
              )
        ),
        Section(
          h,
          { title: "Checks" },
          Evidence(h, {
            key: `evidence:${courseId}:${skillId}`,
            props: { courseId, skillId, skill: skill.value.name, now }
          })
        )
      )
    }
  })
  .pipe(
    Component.provide(
      Layer.mergeAll(LevelsLive, PlayHaptic.layer, PullToRefresh.layer, BackTo.layer).pipe(
        Layer.provideMerge(ReadsLive)
      )
    )
  )
