import { Heading, Pressable, Stack, stack, Tabs, Text, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { AgentActivity } from "../agent-activity/agent-activity.web.ts"
import { rosterSummary } from "../course-roster/course-roster.logic.ts"
import { CourseRoster } from "../course-roster/course-roster.web.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Due } from "../due/due.web.ts"
import { LevelMeter } from "../level/level.web.ts"
import { EmptyState, PageHeader, Section } from "../page/page.web.ts"
import {
  courseRow,
  DESK_TABS,
  deskLabels,
  deskLists,
  type DeskTab,
  firstCourse,
  firstUpWords,
  REVIEWS_LABEL,
  reviewWords,
  rosterOf,
  shownLater,
  shownReviews,
  startLabel,
  teachingKey,
  type TodayScreenOptions
} from "./today.logic.ts"

/** The one thing to do today: what's due in a sentence, and the main button. */
const Plate = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) => {
  const { body, title } = reviewWords(o.reviews, o.now)
  const sentence = body ?? firstUpWords(o.reviews)
  return stack(h.div.class("c-today-plate"), { gap: 6, align: "start" }).children(
    Stack(h, { gap: 2 }).children(
      Heading(h, 2).children(title),
      sentence !== undefined && Text(h, { tone: "quiet" }).class("c-page-words").children(sentence)
    ),
    Pressable(h, { label: startLabel(o), emphasis: "primary", onPress: o.onStart }).class("c-today-start")
  )
}

/** Due now ends on how overdue it is; later today, on its time. */
const ReviewList = <M>(h: Html.H<M>, o: TodayScreenOptions<M>, tab: DeskTab) =>
  DataList(
    h,
    { label: deskLabels[tab] },
    (tab === "now" ? shownReviews(o.reviews) : shownLater(o.reviews)).map(({ at, course, key, level, skill }) => ({
      key,
      title: skill,
      detail: course,
      ends: [
        LevelMeter(h, { skill, level }),
        tab === "now"
          ? Due(h, { at, now: o.now })
          : Time(h, { at, now: o.now, form: "clock", role: "small", tone: "muted", nowrap: true })
      ]
    }))
  )

/** The reviews themselves, on a sheet beside the plate. With both lists, tabs pick one. */
const Desk = <M>(h: Html.H<M>, o: TodayScreenOptions<M>, lists: ReadonlyArray<DeskTab>) => {
  const desk = h.div.class("c-today-desk")
  const [only] = lists
  if (o.desk !== undefined && lists.length > 1) {
    const { key, onPick, tab } = o.desk
    return desk.children(Tabs(h, { key, label: "Reviews", value: tab, tabs: DESK_TABS, onPick }, ReviewList(h, o, tab)))
  }
  return (
    only !== undefined &&
    desk.children(
      Heading(h, 3)
        .class("c-today-desk-title")
        .children(DESK_TABS.find(({ value }) => value === only)?.label ?? ""),
      ReviewList(h, o, only)
    )
  )
}

const Reviews = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) => {
  const lists = deskLists(o)
  return h.section
    .class("c-today-focus")
    .attrs({ "aria-label": REVIEWS_LABEL, "data-desk": lists.length > 0 ? "" : undefined })
    .children(Plate(h, o), Desk(h, o, lists))
}

const Courses = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) => {
  const roster = rosterOf(o.courses)
  return Section(
    h,
    { title: "Your courses" },
    roster === undefined
      ? DataList(h, { label: "Your courses" }, o.courses.map(courseRow))
      : Stack(h, { gap: 3 }).children(
          Text(h, { role: "small", tone: "quiet" }).children(rosterSummary(roster)),
          CourseRoster(h, { label: "Your courses", courses: roster })
        )
  )
}

export const TodayScreen = <M>(h: Html.H<M>, o: TodayScreenOptions<M>) =>
  Stack(h, { gap: 8 })
    .class("c-today")
    .children(
      Stack(h, { gap: 3 }).children(
        PageHeader(h, { title: "Today" }),
        o.teaching.map((agent, i) => AgentActivity(h, agent).key(teachingKey(agent, i)))
      ),
      o.courses.length === 0 ? EmptyState(h, firstCourse(o)) : [Reviews(h, o), Courses(h, o)]
    )
