import type { Native } from "@effect/ui-native"
import { CodeField, Command, Facts, Heading, Pressable, Stack, Text } from "@tutor/design-system/native"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import { type DeviceCodeOptions, deviceCodeWords, enterParts, showParts } from "./device-code.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

const Show = <M>(h: Native.Tags<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "show") return null
  const { command, restart } = showParts(o)
  switch (o.state._tag) {
    case "Waiting":
      return Stack(h, { gap: 4 }).children(
        Facts(h, { layout: "rows" }, [{ label: "Go to", value: o.address }]),
        Command(h, command),
        LiveDot(h, { words: "Waiting for the code", connecting: true })
      )
    case "Expired":
      return Pressable(h, restart)
    case "Approved":
      return null
  }
}

const Enter = <M>(h: Native.Tags<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "enter" || o.state._tag === "Approved") return null
  const { field, submit } = enterParts(o)
  return Stack(h, { gap: 4 }).children(CodeField(h, field), Pressable(h, submit))
}

export const DeviceCode = <M>(h: Native.Tags<M>, o: DeviceCodeOptions<M>) => {
  const { body, status, title } = deviceCodeWords(o)
  return Stack(h, { gap: 5 }).children(
    Stack(h, { gap: 2 }).children(Heading(h, 1).children(title), Text(h, { tone: "quiet" }).children(body)),
    Show(h, o),
    Enter(h, o),
    Status(h, `${o.key}:status`, { text: status })
  )
}
