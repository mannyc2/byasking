import { Icon, Meter, NavLink, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import {
  type CourseRosterOptions,
  goesOnWith,
  progressWords,
  type RosterCourse,
  rosterColumns,
  sessionName
} from "./course-roster.logic.ts"

/** The title's link covers the row and opens the map. The next skill is over that link, and opens the session. */
const Standing = <M>(h: Html.H<M>, course: RosterCourse) => {
  const words = progressWords(course)
  return h.li
    .key(course.key)
    .class("c-standing-row")
    .children(
      h.div
        .class("c-standing-course")
        .children(
          Emblem(h, { title: course.title }),
          NavLink(h, { label: course.title, href: course.href }).class("c-roster-title")
        ),
      h.div.class("c-standing-progress").children(
        course.started &&
          Meter(h, {
            label: `Progress in ${course.title}`,
            value: course.learned,
            max: course.skills,
            words,
            size: "full",
            hideWords: true
          }),
        Span(h, { role: "small", tone: "quiet" }).children(words)
      ),
      course.sessionHref !== undefined &&
        h.a
          .class("c-standing-next")
          .attrs({ href: course.sessionHref, "aria-label": sessionName(course) })
          .children(
            h.span.class("c-standing-play").children(Icon(h, { name: "play" })),
            h.span.class("c-standing-skill").children(goesOnWith(course))
          )
    )
}

const Line = <M>(h: Html.H<M>, course: RosterCourse) =>
  h.li
    .key(course.key)
    .class("c-roster-line")
    .children(
      Emblem(h, { title: course.title }),
      NavLink(h, { label: course.title, href: course.href }).class("c-roster-title"),
      course.sessionHref !== undefined &&
        NavLink(h, { label: "Start", href: course.sessionHref, emphasis: "soft", size: "small" })
          .class("c-roster-start")
          .attr("aria-label", sessionName(course))
    )

export const CourseRoster = <M>(h: Html.H<M>, { courses, label, layout }: CourseRosterOptions) => {
  if (layout === "lines") {
    return h.ul
      .class("c-panel c-rows")
      .attr("aria-label", label)
      .children(courses.map((course) => Line(h, course)))
  }
  return h.div.class("c-panel c-standing").children(
    // Each row's parts already say what they are to a screen reader.
    h.div
      .class("c-standing-heads")
      .attr("aria-hidden", "true")
      .children(rosterColumns.map((words) => Span(h, { role: "small", tone: "muted" }).key(words).children(words))),
    h.ul
      .class("c-rows")
      .attr("aria-label", label)
      .children(courses.map((course) => Standing(h, course)))
  )
}
