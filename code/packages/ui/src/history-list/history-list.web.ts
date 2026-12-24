import { NavLink, Span, Stack, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import { GradeBadge } from "../evidence-list/evidence-list.view.ts"
import { webKit } from "../kit/kit.web.ts"
import {
  type HistoryListOptions,
  type HistorySession,
  type HistorySkill,
  sessionWords,
  skillGrades
} from "./history-list.logic.ts"
import * as views from "./history-list.view.ts"

/** A skill and how it went. The whole row opens the skill, where its grades can be changed. */
const SkillRow = <M>(h: Html.H<M>, skill: HistorySkill) =>
  h.li
    .class("c-history-skill")
    .key(skill.key)
    .children(
      NavLink(h, { label: skill.name, href: skill.href }).class("c-list-link"),
      h.div
        .class("c-history-grades")
        .children(skillGrades(skill).map((grade) => GradeBadge(webKit(h), grade).key(grade.words)))
    )

/** One session: the course, who taught it and when, over the skills it checked. */
const Session = <M>(h: Html.H<M>, o: HistoryListOptions<M>, session: HistorySession) =>
  h.li
    .class("c-panel c-history-session")
    .key(session.key)
    .children(
      h.div.class("c-history-head").children(
        Emblem(h, { title: session.course }),
        Stack(h, { gap: 0 })
          .class("c-history-words")
          .children(
            Span(h, { role: "label" }).children(session.course),
            Span(h, { role: "small", tone: "muted" }).children(sessionWords(session))
          ),
        Time(h, { at: session.at, now: o.now, form: "clock", role: "small", tone: "muted" }).class("c-history-time")
      ),
      session.skills.length > 0 &&
        h.ul
          .class("c-history-skills")
          .attr("aria-label", `Skills checked in ${session.course}`)
          .children(session.skills.map((skill) => SkillRow(h, skill)))
    )

export const HistoryList = <M>(h: Html.H<M>, o: HistoryListOptions<M>) =>
  views.HistoryList(webKit(h), o, (day) =>
    h.ul.class("c-history-sessions").children(day.map((session) => Session(h, o, session)))
  )
