import { Mark, NavLink, row, ScreenReaderOnly, Span, stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { LevelMeter } from "../level/level.web.ts"
import {
  ALL_TAUGHT,
  type CourseRosterOptions,
  ROSTER_CLEAR,
  ROSTER_COLUMNS,
  type RosterCourse,
  rosterNames,
  sessionVerb,
  skillsWords
} from "./course-roster.logic.ts"

/** A small link that looks like a button, named for its course. */
const Action = <M>(h: Html.H<M>, label: string, name: string, href: string, emphasis: "bare" | "plain") =>
  NavLink(h, { label, href, emphasis, ...(emphasis === "plain" ? { icon: "play" as const } : {}) })
    .key(label)
    .attrs({ "data-size": "small", "aria-label": name })

/** The skill to teach next, and how far along it is. */
const Next = <M>(h: Html.H<M>, { nextSkill, nextSkillLevel }: RosterCourse) =>
  stack(h.div.class("c-roster-next"), { gap: 1, align: "start" }).children(
    nextSkill === null
      ? Span(h, { role: "small", tone: "quiet" }).children(ALL_TAUGHT)
      : [
          Span(h).key("skill").children(ScreenReaderOnly(h).children("Up next: "), nextSkill),
          nextSkillLevel !== undefined && LevelMeter(h, { skill: nextSkill, level: nextSkillLevel }).key("level")
        ]
  )

/** What's due, highlighted, or a quiet word that nothing is. Screen readers hear "reviews" too. */
const Due = <M>(h: Html.H<M>, due: number) =>
  h.div
    .class("c-roster-due")
    .children(
      due > 0
        ? Span(h, { role: "label", nowrap: true }).children(
            Mark(h, { state: "attention" }).children(
              String(due),
              ScreenReaderOnly(h).children(due === 1 ? " review" : " reviews"),
              " due"
            )
          )
        : Span(h, { role: "small", tone: "quiet" }).children(ROSTER_CLEAR)
    )

const CourseRow = <M>(h: Html.H<M>, course: RosterCourse) => {
  const names = rosterNames(course)
  return h.li
    .key(course.key)
    .class("c-roster-row")
    .children(
      stack(h.div.class("c-roster-course"), { gap: 0, align: "start" }).children(
        NavLink(h, { label: course.title, href: course.href }).class("c-roster-title"),
        Span(h, { role: "small", tone: "quiet" }).children(skillsWords(course.skills))
      ),
      Next(h, course),
      Due(h, course.due),
      row(h.div.class("c-roster-actions"), { gap: 1, wrap: true }).children(
        Action(h, "Map", names.map, course.href, "bare"),
        course.studioHref !== undefined && Action(h, "Edit in Studio", names.studio, course.studioHref, "bare"),
        course.sessionHref !== undefined &&
          Action(h, sessionVerb(course), names.session, course.sessionHref, "plain").class("c-roster-go")
      )
    )
}

/** One sheet, ruled between its rows, with the columns named once at its head. */
export const CourseRoster = <M>(h: Html.H<M>, o: CourseRosterOptions) =>
  h.div.class("c-roster").children(
    h.div.class("c-roster-sheet").children(
      h.div
        .class("c-roster-head")
        .attr("aria-hidden", "true")
        .children(
          ROSTER_COLUMNS.map((column) => Span(h, { role: "small", tone: "quiet" }).key(column).children(column)),
          h.span.key("actions")
        ),
      h.ul
        .class("c-roster-rows")
        .attr("aria-label", o.label)
        .children(o.courses.map((course) => CourseRow(h, course)))
    )
  )
