import { Announce, CodeField, Command, Facts, Heading, Pressable, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { LiveDot } from "../agent-activity/agent-activity.web.ts"
import { type DeviceCodeOptions, deviceCodeWords, enterParts, showParts } from "./device-code.logic.ts"

const Show = <M>(h: Html.H<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "show") return null
  const { command, restart } = showParts(o)
  switch (o.state._tag) {
    case "Waiting":
      return Stack(h, { gap: 4 }).children(
        Facts(h, { layout: "rows" }, [{ label: "Go to", value: o.address }]),
        h.div.class("c-auth-code").children(Command(h, command)),
        LiveDot(h, { words: "Waiting for the code", connecting: true })
      )
    case "Expired":
      return Pressable(h, restart).class("c-auth-submit")
    case "Approved":
      return null
  }
}

const Enter = <M>(h: Html.H<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "enter" || o.state._tag === "Approved") return null
  const { field, submit } = enterParts(o)
  return Stack(h, { gap: 4 }).children(CodeField(h, field), Pressable(h, submit).class("c-auth-submit"))
}

export const DeviceCode = <M>(h: Html.H<M>, o: DeviceCodeOptions<M>) => {
  const { body, status, title } = deviceCodeWords(o)
  return Stack(h, { gap: 5 })
    .class("c-auth-form")
    .children(
      Stack(h, { gap: 2 }).children(Heading(h, 1).children(title), Text(h, { tone: "quiet" }).children(body)),
      Show(h, o),
      Enter(h, o),
      Announce(h, { text: status })
    )
}
