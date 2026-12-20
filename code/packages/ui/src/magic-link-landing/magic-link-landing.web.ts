import { Announce, Heading, NavLink, Pressable, Skeleton, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { landingAction, landingWords, type MagicLinkLandingOptions } from "./magic-link-landing.logic.ts"

export const MagicLinkLanding = <M>(h: Html.H<M>, o: MagicLinkLandingOptions<M>) => {
  const { body, title } = landingWords(o.state)
  const action = landingAction(o)
  return Stack(h, { gap: 4, align: "start" })
    .class("c-auth-form")
    .children(
      Heading(h, 1).children(title),
      body === undefined
        ? h.div
            .class("c-auth-wait")
            .attr("aria-hidden", "true")
            .children(Skeleton(h, { lines: 2 }))
        : Text(h, { tone: "quiet" }).children(body),
      action?._tag === "Press" && Pressable(h, action.press),
      action?._tag === "Link" && NavLink(h, action.link),
      Announce(h, { text: body === undefined ? title : `${title}. ${body}` })
    )
}
