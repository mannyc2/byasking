import type { ScreenLinkKit } from "../kit/kit.ts"
import { landingAction, landingWords, type MagicLinkLandingOptions } from "./magic-link-landing.logic.ts"

export const MagicLinkLanding = <M>(Ui: ScreenLinkKit<M>, o: MagicLinkLandingOptions<M>) => {
  const { body, title } = landingWords(o.state)
  const action = landingAction(o)
  return Ui.AuthCard(
    { icon: "link", title, lead: body },
    Ui.Stack({ gap: 4 }).children(
      // It holds the words' place while the link is checked.
      body === undefined && Ui.hidden(Ui.Block({})).children(Ui.Skeleton({ lines: 2 })),
      action?._tag === "Press" && Ui.MainButton(action.press),
      action?._tag === "Link" && Ui.MainLink(action.link),
      Ui.Announce({ key: "magic-link:status", text: body === undefined ? title : `${title}. ${body}` })
    )
  )
}
