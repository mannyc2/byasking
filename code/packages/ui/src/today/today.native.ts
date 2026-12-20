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
  reviewWords,
  shownReviews,
  startLabel,
  type TodayScreenOptions
} from "./today.logic.ts"

const Reviews = <M>(h: Native.Tags<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  return Stack(h, { gap: 4 }).children(
    Stack(h, { gap: 2 }).children(
      Heading(h, 2).children(title),
      body !== undefined && Text(h, { tone: "quiet" }).children(body)
    ),
    o.reviews.due > 0 &&
      DataList(
        h,
        { label: "The oldest reviews due" },
        shownReviews(o.reviews).map(({ at, course, key, level, skill }) => ({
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
      o.teaching.map((agent) => AgentActivity(h, agent).key(agent.href))
    ),
    o.courses.length === 0
      ? EmptyState(h, firstCourse(o))
      : [
          Reviews(h, o),
          Section(h, { title: "Your courses" }, DataList<M>(h, { label: "Your courses" }, o.courses.map(courseRow)))
        ]
  )
