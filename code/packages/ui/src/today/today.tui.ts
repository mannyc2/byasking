import type { OpenTui } from "@effect/ui-opentui"
import { Heading, NavLink, Stack, Text } from "@tutor/design-system/tui"
import { AgentActivity } from "../agent-activity/agent-activity.tui.ts"
import { DataList } from "../data-list/data-list.tui.ts"
import { Due } from "../due/due.view.ts"
import { LevelMeter } from "../level/level.tui.ts"
import { EmptyState, PageHeader, Section } from "../page/page.tui.ts"
import {
  courseRow,
  firstCourse,
  listedReviews,
  reviewList,
  reviewRow,
  reviewWords,
  type TodayScreenOptions
} from "./today.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

/** What's due, with the keyboard already on the oldest, so Enter is all it takes to review it. */
const Reviews = <M>(h: OpenTui.Tags<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  const listed = listedReviews(o)
  return Stack(h, { gap: 4 }).children(
    Stack(h).children(Heading(h, 2).children(title), body !== undefined && Text(h, { tone: "quiet" }).children(body)),
    listed.length > 0 &&
      DataList(
        h,
        reviewList(o),
        listed.map((review, i) => {
          const { go, ...row } = reviewRow(review)
          return {
            ...row,
            go: go === undefined ? undefined : { ...go, focused: i === 0 },
            ends: [
              LevelMeter(h, { skill: review.skill, level: review.level }),
              Due(tuiKit(h), { at: review.at, now: o.now })
            ]
          }
        })
      )
  )
}

/** With nothing due, the keyboard is on the way back into the course taught last. */
const Courses = <M>(h: OpenTui.Tags<M>, { courses, reviews }: TodayScreenOptions<M>) =>
  Section(
    h,
    { title: "Your courses" },
    DataList(
      h,
      { label: "Your courses" },
      courses.map((course, i) => ({
        ...courseRow(course),
        act:
          course.sessionHref === undefined
            ? undefined
            : NavLink(h, {
                key: `session:${course.key}`,
                label: course.started === true ? "Resume" : "Start",
                href: course.sessionHref,
                emphasis: "soft",
                size: "small",
                focused: i === 0 && reviews.due === 0
              })
      }))
    )
  )

export const TodayScreen = <M>(h: OpenTui.Tags<M>, o: TodayScreenOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Stack(h).children(
      PageHeader<M>(h, { title: "Today" }),
      o.teaching.length > 0 && AgentActivity(h, { teaching: o.teaching })
    ),
    o.courses.length === 0 ? EmptyState(h, firstCourse(o)) : [Reviews(h, o), Courses(h, o)]
  )
