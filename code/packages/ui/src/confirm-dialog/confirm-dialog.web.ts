import { Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { confirmDialog, type ConfirmDialogOptions } from "./confirm-dialog.logic.ts"

export const ConfirmDialog = <M>(h: Html.H<M>, o: ConfirmDialogOptions<M>) => {
  const { cancel, confirm, dialog } = confirmDialog(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 3 }).children(
      o.losses !== undefined &&
        h.ul.class("c-losses").children(o.losses.map((loss) => h.li.key(loss).children(Text(h).children(loss)))),
      Text(h, { tone: "quiet" }).children(o.recovery),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice" }), Text(h).children(o.error))
    ),
    [Pressable(h, cancel), Pressable(h, confirm)]
  )
}
