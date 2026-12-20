import type { OpenTui } from "@effect/ui-opentui"
import { Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { confirmDialog, type ConfirmDialogOptions, lossesOf } from "./confirm-dialog.logic.ts"

/** The title asks, the description says whether it can come back, and Cancel comes first. */
export const ConfirmDialog = <M>(h: OpenTui.Tags<M>, o: ConfirmDialogOptions<M>) => {
  const { confirm, dialog } = confirmDialog(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 3 }).children(
      Stack(h).children(lossesOf(o).map((loss, i) => Text(h).key(`${i}:${loss}`).children(loss))),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(Icon(h, { name: "notice" }), Text(h).children(o.error))
    ),
    [Pressable(h, confirm)]
  )
}
