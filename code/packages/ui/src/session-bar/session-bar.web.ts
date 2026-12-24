import { Heading, NavLink, Pressable, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import { SteerMenu } from "../steer-menu/steer-menu.view.ts"
import { StepDots } from "../step-dots/step-dots.web.ts"
import { TeacherMenu } from "../teacher-menu/teacher-menu.view.ts"
import { endButton, exitLink, fullscreenLink, panelButton, type SessionBarOptions } from "./session-bar.logic.ts"
import { webKit } from "../kit/kit.web.ts"

/** One line on a wide window. On a phone the beats go under it. */
export const SessionBar = <M>(h: Html.H<M>, o: SessionBarOptions<M>) =>
  h.div
    .class("c-sess-bar")
    .children(
      h.div
        .class("c-sess-lead")
        .children(
          o.exit !== undefined && NavLink(h, exitLink(o.exit)),
          o.course !== undefined && Emblem(h, { title: o.course, size: "small" }),
          h.div
            .class("c-sess-title")
            .children(
              Heading(h, 1, { role: "label" }).children(o.title),
              o.course !== undefined && Span(h, { role: "small", tone: "muted" }).children(o.course)
            )
        ),
      o.steps !== undefined && h.div.class("c-sess-steps").children(StepDots(h, o.steps)),
      h.div
        .class("c-sess-tools")
        .children(
          o.fullscreenHref !== undefined && NavLink(h, fullscreenLink(o.fullscreenHref)),
          o.teacher !== undefined && TeacherMenu(webKit(h), o.teacher),
          o.panel !== undefined && Pressable(h, panelButton(o.panel)).class("c-sess-panel-toggle"),
          o.steer !== undefined && SteerMenu(webKit(h), o.steer),
          o.onEnd !== undefined && Pressable(h, endButton(o.onEnd))
        )
    )
