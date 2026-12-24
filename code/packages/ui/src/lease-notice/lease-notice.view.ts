import { space } from "@tutor/design-system/tokens"
import type { ScreenKit } from "../kit/kit.ts"
import { leaseButtons, type LeaseNoticeOptions, leaseWords } from "./lease-notice.logic.ts"

export const LeaseNotice = <M>(Ui: ScreenKit<M>, o: LeaseNoticeOptions<M>) => {
  const { body, title } = leaseWords(o.holder)
  const { takeOver, watch } = leaseButtons(o)
  const root = Ui.surface === "web" ? Ui.Row({ gap: 4, justify: "between", wrap: true }) : Ui.Stack({ gap: 3 })
  return Ui.look(root, {
    web: "c-panel c-lease",
    attrs: { "data-tone": "tint" },
    panel: "tint",
    native: { padding: space[4] }
  }).children(
    Ui.Stack({ gap: 0 }).children(
      Ui.Text({ role: "label" }).children(title),
      Ui.Text({ role: "small", tone: "quiet" }).children(body)
    ),
    Ui.Row({ gap: 2 }).children(Ui.Pressable(watch), Ui.Pressable(takeOver))
  )
}
