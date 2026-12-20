import type { OpenTui } from "@effect/ui-opentui"
import { Heading, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { AgentActivity } from "../agent-activity/agent-activity.tui.ts"
import { DataList } from "../data-list/data-list.tui.ts"
import { Due } from "../due/due.tui.ts"
import { LevelMeter } from "../level/level.tui.ts"
import { EmptyState, PageHeader, Section } from "../page/page.tui.ts"
import {
  courseRow,
  firstCourse,
  REVIEWS_LABEL,
  reviewWords,
  shownReviews,
  startLabel,
  teachingKey,
  type TodayScreenOptions
} from "./today.logic.ts"

/** What's due, with the keyboard already on the way to start, so Enter is all it takes. */
const Reviews = <M>(h: OpenTui.Tags<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  const shown = shownReviews(o.reviews)
  return Stack(h, { gap: 4 })
    .attr("aria-label", REVIEWS_LABEL)
    .children(
      Stack(h).children(Heading(h, 2).children(title), body !== undefined && Text(h, { tone: "quiet" }).children(body)),
      shown.length > 0 &&
        DataList(
          h,
          { label: "The oldest reviews due" },
          shown.map(({ at, course, key, level, skill }) => ({
            key,
            title: skill,
            detail: course,
            ends: [LevelMeter(h, { skill, level }), Due(h, { at, now: o.now })]
          }))
        ),
      Pressable(h, { label: startLabel(o), emphasis: "primary", shortcut: "Enter", onPress: o.onStart }).focused(true)
    )
}

export const TodayScreen = <M>(h: OpenTui.Tags<M>, o: TodayScreenOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Stack(h).children(
      PageHeader<M>(h, { title: "Today" }),
      o.teaching.map((agent, i) => AgentActivity(h, agent).key(teachingKey(agent, i)))
    ),
    o.courses.length === 0
      ? EmptyState(h, firstCourse(o))
      : [
          Reviews(h, o),
          Section(h, { title: "Your courses" }, DataList<M>(h, { label: "Your courses" }, o.courses.map(courseRow)))
        ]
  )
