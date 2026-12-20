import { Announce, Heading, Pressable, Row, Stack, Text, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { checkEmailActions, type CheckEmailOptions, checkEmailWords, resentWords } from "./check-email.logic.ts"

export const CheckEmail = <M>(h: Html.H<M>, o: CheckEmailOptions<M>) => {
  const { body, title } = checkEmailWords(o)
  const { change, resend } = checkEmailActions(o)
  return Stack(h, { gap: 5 })
    .class("c-auth-form")
    .children(
      Stack(h, { gap: 2 }).children(Heading(h, 1).children(title), Text(h, { tone: "quiet" }).children(body)),
      o.state._tag === "Resent" && Text(h).children(resentWords),
      o.state._tag === "ResendLater" &&
        Text(h, { tone: "quiet" }).children(
          "You can ask for another ",
          Time(h, { at: o.state.until, now: o.now }),
          "."
        ),
      Row(h, { gap: 3, wrap: true }).children(Pressable(h, resend), Pressable(h, change)),
      Announce(h, { text: o.state._tag === "Resent" ? resentWords : "" })
    )
}
