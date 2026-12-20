import { Heading, Pressable, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { AgentActivity } from "../agent-activity/agent-activity.web.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Due } from "../due/due.web.ts"
import { LevelMeter } from "../level/level.web.ts"
import { EmptyState, PageHeader, Section } from "../page/page.web.ts"
import {
  courseRow,
  firstCourse,
  reviewWords,
  shownReviews,
  startLabel,
  type TodayScreenOptions
} from "./today.logic.ts"

const Reviews = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  return stack(h.section, { gap: 4 }).children(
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
    Pressable(h, { label: startLabel(o), emphasis: "primary", onPress: o.onStart }).class("c-today-start")
  )
}

export const TodayScreen = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) =>
  Stack(h, { gap: 8 }).children(
    Stack(h, { gap: 3 }).children(
      PageHeader(h, { title: "Today" }),
      o.teaching.map((agent) => AgentActivity(h, agent).key(agent.href))
    ),
    o.courses.length === 0
      ? EmptyState(h, firstCourse(o))
      : [
          Reviews(h, o),
          Section(h, { title: "Your courses" }, DataList(h, { label: "Your courses" }, o.courses.map(courseRow)))
        ]
  )
