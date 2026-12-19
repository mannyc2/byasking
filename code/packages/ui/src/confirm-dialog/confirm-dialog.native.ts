import type { Native } from "@effect/ui-native"
import { Announce, Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { confirmDialog, type ConfirmDialogOptions } from "./confirm-dialog.logic.ts"

export const ConfirmDialog = <M>(h: Native.Tags<M>, o: ConfirmDialogOptions<M>) => {
  const { cancel, confirm, dialog } = confirmDialog(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 3 }).children(
      o.losses !== undefined && Stack(h, { gap: 1 }).children(o.losses.map((loss) => Text(h).key(loss).children(loss))),
      Text(h, { tone: "quiet" }).children(o.recovery),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "notice" }),
          Text(h).style({ flexShrink: 1 }).children(o.error),
          Announce(h, { text: o.error })
        )
    ),
    [Pressable(h, cancel), Pressable(h, confirm)]
  )
}
