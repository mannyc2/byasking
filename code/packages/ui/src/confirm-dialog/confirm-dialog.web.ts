import { Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { confirmDialog, type ConfirmDialogOptions, lossesOf } from "./confirm-dialog.logic.ts"

/** The title asks, the description says whether it can come back, and focus starts on Cancel. */
export const ConfirmDialog = <M>(h: Html.H<M>, o: ConfirmDialogOptions<M>) => {
  const { confirm, dialog } = confirmDialog(o)
  const losses = lossesOf(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 3 }).children(
      losses.length > 0 &&
        h.ul
          .class("c-losses")
          .children(losses.map((loss, i) => h.li.key(`${i}:${loss}`).children(Text(h).children(loss)))),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice" }), Text(h).children(o.error))
    ),
    [Pressable(h, confirm)]
  )
}
