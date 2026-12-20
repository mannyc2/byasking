import type { Native } from "@effect/ui-native"
import { Announce, Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { confirmDialog, type ConfirmDialogOptions, lossesOf } from "./confirm-dialog.logic.ts"

/** The title asks, the description says whether it can come back, and Cancel comes first. */
export const ConfirmDialog = <M>(h: Native.Tags<M>, o: ConfirmDialogOptions<M>) => {
  const { confirm, dialog } = confirmDialog(o)
  const losses = lossesOf(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 3 }).children(
      losses.length > 0 &&
        Stack(h, { gap: 1 })
          .prop("role", "list")
          .children(losses.map((loss, i) => Text(h).key(`${i}:${loss}`).prop("role", "listitem").children(loss))),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "notice" }),
          Text(h).style({ flexShrink: 1 }).children(o.error),
          Announce(h, { key: `${o.key}:error`, text: o.error })
        )
    ),
    [Pressable(h, confirm)]
  )
}
