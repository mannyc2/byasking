import type { Content, Kit } from "../kit/kit.ts"
import { askParts, type DeviceCodeOptions, deviceCodeWords, enterParts, showParts } from "./device-code.logic.ts"

const Show = <M>(Ui: Kit<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "show") return null
  const { command, restart } = showParts(o)
  switch (o.state._tag) {
    case "Waiting":
      return Ui.Stack({ gap: 4, align: Ui.surface === "web" ? "center" : "stretch" }).children(
        Ui.surface === "tui" && Ui.Facts({ layout: "rows" }, [{ label: "Go to", value: o.address }]),
        Ui.Wrap("c-auth-code", Ui.Command(command)),
        Ui.Span({ role: "small", tone: "quiet" }).children("Waiting for the code")
      )
    case "Expired":
      return Ui.MainButton(restart)
    case "Approved":
      return null
  }
}

const Enter = <M>(Ui: Kit<M>, o: DeviceCodeOptions<M>) => {
  if (o.side !== "enter" || o.state._tag === "Approved") return null
  if (o.asks !== undefined && o.state._tag === "Waiting") {
    const { approve, deny, items, lead } = askParts(o.asks)
    return Ui.Stack({ gap: 4 }).children(
      Ui.Stack({ gap: 2 }).children(Ui.Text().children(lead), Ui.CheckList({ items })),
      Ui.Pair(deny, approve)
    )
  }
  const { field, submit } = enterParts(o)
  return Ui.Stack({ gap: 4 }).children(Ui.CodeField(field), Ui.MainButton(submit))
}

/** The `foot` is the page's own small words, under the controls. */
export const DeviceCode = <M>(Ui: Kit<M>, o: DeviceCodeOptions<M>, slots: { readonly foot?: Content<M> } = {}) => {
  const { body, status, title } = deviceCodeWords(o)
  return Ui.AuthCard(
    { icon: o.state._tag === "Approved" ? "check" : "device", title, lead: body },
    // A terminal has nothing more to show once it's approved, and an empty stack would leave a gap.
    (Ui.surface !== "tui" || o.state._tag !== "Approved") &&
      Ui.Stack({ gap: 4 }).children(Show(Ui, o), Enter(Ui, o), Ui.Announce({ key: `${o.key}:status`, text: status })),
    slots
  )
}
