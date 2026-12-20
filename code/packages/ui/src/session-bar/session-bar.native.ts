import type { Native } from "@effect/ui-native"
import { grow, Heading, NavLink, Pressable, Row, SceneBar, stack } from "@tutor/design-system/native"
import { Citation } from "../citation/citation.native.ts"
import { SteerMenu } from "../steer-menu/steer-menu.native.ts"
import { endButton, fullscreenLink, type SessionBarOptions } from "./session-bar.logic.ts"

/** The source goes under the title, since a phone has no room beside it. */
export const SessionBar = <M>(h: Native.Tags<M>, o: SessionBarOptions<M>) =>
  SceneBar(h).children(
    grow(stack(h.view, { gap: 1, align: "start" })).children(
      Heading(h, 1, { role: "label" }).children(o.title),
      o.source !== undefined && Citation(h, o.source)
    ),
    Row(h, { gap: 2 }).children(
      o.fullscreenHref !== undefined && NavLink(h, fullscreenLink(o.fullscreenHref)),
      o.steer !== undefined && SteerMenu(h, o.steer),
      o.onEnd !== undefined && Pressable(h, endButton(o.onEnd))
    )
  )
