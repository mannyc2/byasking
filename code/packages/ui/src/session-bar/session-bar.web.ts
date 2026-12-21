import { Heading, NavLink, Pressable, Row, SceneBar } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Citation } from "../citation/citation.web.ts"
import { SteerMenu } from "../steer-menu/steer-menu.web.ts"
import { endButton, fullscreenLink, panelButton, type SessionBarOptions } from "./session-bar.logic.ts"

export const SessionBar = <M>(h: Html.H<M>, o: SessionBarOptions<M>) =>
  SceneBar(h).children(
    Row(h, { gap: 3, wrap: true })
      .class("c-sess-title")
      .children(Heading(h, 1, { role: "label" }).children(o.title), o.source !== undefined && Citation(h, o.source)),
    Row(h, { gap: 2 }).children(
      o.fullscreenHref !== undefined && NavLink(h, fullscreenLink(o.fullscreenHref)),
      o.panel !== undefined && Pressable(h, panelButton(o.panel)).class("c-sess-panel-toggle"),
      o.steer !== undefined && SteerMenu(h, o.steer),
      o.onEnd !== undefined && Pressable(h, endButton(o.onEnd))
    )
  )
