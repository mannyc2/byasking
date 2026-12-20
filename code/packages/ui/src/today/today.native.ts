import type { Native } from "@effect/ui-native"
import { Heading, Pressable, Stack, Text } from "@tutor/design-system/native"
import { AgentActivity } from "../agent-activity/agent-activity.native.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { Due } from "../due/due.native.ts"
import { LevelMeter } from "../level/level.native.ts"
import { EmptyState, PageHeader, Section } from "../page/page.native.ts"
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

const Reviews = <M>(h: Native.Tags<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  const shown = shownReviews(o.reviews)
  return Stack(h, { gap: 4 })
    .props({ role: "region", accessibilityLabel: REVIEWS_LABEL })
    .children(
      Stack(h, { gap: 2 }).children(
        Heading(h, 2).children(title),
        body !== undefined && Text(h, { tone: "quiet" }).children(body)
      ),
      // An empty list would still draw its hairline.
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
      Pressable(h, { label: startLabel(o), emphasis: "primary", onPress: o.onStart })
    )
}

export const TodayScreen = <M>(h: Native.Tags<M>, o: TodayScreenOptions<M>) =>
  Stack(h, { gap: 8 }).children(
    Stack(h, { gap: 3 }).children(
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
