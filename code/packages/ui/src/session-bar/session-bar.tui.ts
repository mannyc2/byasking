import type { OpenTui } from "@effect/ui-opentui"
import { Heading, NavLink, Pressable, Row, SceneBar, Stack } from "@tutor/design-system/tui"
import { Citation } from "../citation/citation.tui.ts"
import { SteerMenu } from "../steer-menu/steer-menu.tui.ts"
import { endButton, fullscreenLink, type SessionBarOptions } from "./session-bar.logic.ts"

/** The title and its controls on one line. The source opens under it, so it has the width to be read. */
export const SessionBar = <M>(h: OpenTui.Tags<M>, o: SessionBarOptions<M>) =>
  Stack(h)
    .style({ flexShrink: 0 })
    .children(
      SceneBar(h)
        .style({ justifyContent: "space-between", alignItems: "flex-start" })
        .children(
          Heading(h, 1).children(o.title),
          Row(h, { gap: 2 })
            .style({ flexShrink: 0 })
            .children(
              o.steer !== undefined && SteerMenu(h, o.steer),
              o.fullscreenHref !== undefined && NavLink(h, fullscreenLink(o.fullscreenHref)),
              o.onEnd !== undefined && Pressable(h, endButton(o.onEnd))
            )
        ),
      o.source !== undefined && Citation(h, o.source)
    )
