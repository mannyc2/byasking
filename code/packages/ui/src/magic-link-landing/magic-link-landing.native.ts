import type { Native } from "@effect/ui-native"
import { Heading, NavLink, Pressable, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { landingAction, landingWords, type MagicLinkLandingOptions } from "./magic-link-landing.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

export const MagicLinkLanding = <M>(h: Native.Tags<M>, o: MagicLinkLandingOptions<M>) => {
  const { body, title } = landingWords(o.state)
  const action = landingAction(o)
  return Stack(h, { gap: 4 }).children(
    Heading(h, 1).children(title),
    body === undefined
      ? h.view.prop("accessibilityElementsHidden", true).children(Skeleton(h, { lines: 2 }))
      : Text(h, { tone: "quiet" }).children(body),
    action?._tag === "Press" && Pressable(h, action.press),
    action?._tag === "Link" && NavLink(h, action.link),
    Status(h, "magic-link:status", { text: body === undefined ? title : `${title}. ${body}` })
  )
}
