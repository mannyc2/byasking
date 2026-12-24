import { MISCONCEPTIONS_EMPTY } from "@tutor/ui/dashboard/logic"
import { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import { LevelLadder, Misconceptions, RaiseLevel, RetentionCurve } from "@tutor/ui/dashboard/tui"
import { EmptyState, Section } from "@tutor/ui/tui"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ScreenKeys } from "../keys.ts"
import { TuiRoute } from "../routes.ts"
import { Evidence } from "./Evidence.ts"
import { isBroken } from "@tutor/client/failures"
import { Failure, Loading, Problem, Screen } from "./parts.ts"
import { DISPUTED, RAISE_FAILED, SKILL_GONE, SkillLogic, SkillMessage, skillOf, skillParts } from "@tutor/client/skill"

/** One skill: its level and how to raise it, how well it's remembered, what trips the learner up, and the checks. */
export const SkillScreen = OpenTui.component(SkillLogic).make({
  view: (h, model) => {
    const { courseId, now, skillId } = h.props
    const { course, history } = h.queries
    const broken = isBroken(course) ? course : isBroken(history) ? history : undefined
    if (broken !== undefined) {
      const { cause, waiting } = broken
      const away = { label: "Course", href: TuiRoute.Course.href({ params: { courseId } }) }
      const retry = { onRetry: SkillMessage.PressedRetry(), retrying: waiting }
      return Screen(h, "Skill", Failure(h, { ...retry, cause, what: "this skill", away }))
    }
    const read = Option.all({ course: AsyncResult.value(course), history: AsyncResult.value(history) })
    if (Option.isNone(read) || now === null) return Screen(h, "Skill", Loading(h, "Loading this skill.", 8))
    const found = skillOf(h.queries, skillId)
    if (Option.isNone(found)) {
      return Screen(h, "Skill", EmptyState(h, SKILL_GONE))
    }
    const parts = skillParts(model, found.value, read.value.history, now)
    return Screen(h, parts.heading, [
      ScreenKeys(h, "Skill", { r: SkillMessage.PressedRaise() }),
      Section(
        h,
        { title: "Level" },
        Stack(h, { gap: 4 }).children(
          LevelLadder(h, parts.ladder),
          RaiseLevel(h, parts.raise),
          Problem(h, model.failed ? RAISE_FAILED : null)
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
              model.disputed !== null && Text(h).attr("role", "status").children(DISPUTED)
            )
      ),
      Section(
        h,
        { title: "Checks" },
        Evidence(h, {
          key: `evidence:${courseId}:${skillId}`,
          props: { courseId, skillId, skill: found.value.name, now }
        })
      )
    ])
  }
})
