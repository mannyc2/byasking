import { todayWords } from "@tutor/design-system/options"
import { AgentActivity } from "../agent-activity/agent-activity.view.ts"
import { byBegun, type CourseRosterOptions } from "../course-roster/course-roster.logic.ts"
import type { ScreenLinkKit } from "../kit/kit.ts"
import {
  BEGUN_LABEL,
  courseRow,
  firstCourse,
  FRESH_LABEL,
  listedReviews,
  reviewList,
  reviewRow,
  reviewWhen,
  reviewWords,
  rosterOf,
  type TodayScreenOptions
} from "./today.logic.ts"

/** What's due in a sentence, then each review by name, with its own way in. */
const Reviews = <M>(Ui: ScreenLinkKit<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  const listed = listedReviews(o)
  const list =
    listed.length > 0 &&
    Ui.DataList(
      reviewList(o),
      listed.map((review) => ({
        ...reviewRow(review),
        lead: Ui.Emblem({ title: review.course }),
        ends: [Ui.Span({ role: "small", tone: "quiet", nowrap: true }).children(reviewWhen(review, o.now))]
      }))
    )
  if (Ui.surface === "web") return Ui.Section({ title, ...(body !== undefined && { detail: body }) }, list)
  return Ui.Stack({ gap: 4 }).children(
    Ui.Stack({ gap: 1 }).children(
      Ui.Heading(2).children(title),
      body !== undefined && Ui.Text({ tone: "quiet" }).children(body)
    ),
    list
  )
}

const Courses = <M>(Ui: ScreenLinkKit<M>, o: TodayScreenOptions<M>) => {
  const roster = rosterOf(o.courses)
  if (roster === undefined) {
    const rows = o.courses.map((course) => ({ ...courseRow(course), lead: Ui.Emblem({ title: course.title }) }))
    return [Ui.Section({ title: "Your courses" }, Ui.DataList({ label: "Your courses" }, rows))]
  }
  const { begun, fresh } = byBegun(roster)
  const part = (label: string, layout: CourseRosterOptions["layout"], courses: CourseRosterOptions["courses"]) =>
    courses.length > 0 && Ui.Section({ title: label }, Ui.CourseRoster({ label, layout, courses }))
  return [part(BEGUN_LABEL, "progress", begun), part(FRESH_LABEL, "lines", fresh)]
}

export const TodayScreen = <M>(Ui: ScreenLinkKit<M>, o: TodayScreenOptions<M>) => {
  const web = Ui.surface === "web"
  return Ui.Stack({ gap: web ? 10 : 8 }).children(
    Ui.Stack({ gap: web ? 6 : 5 }).children(
      Ui.PageHeader({ title: "Today", description: todayWords(o.now) }),
      o.teaching.length > 0 && AgentActivity(Ui, { teaching: o.teaching })
    ),
    o.courses.length === 0 ? Ui.EmptyState(firstCourse(o)) : [Reviews(Ui, o), ...Courses(Ui, o)]
  )
}
