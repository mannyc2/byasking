import type { Kit } from "../kit/kit.ts"
import { confirmDialog, type ConfirmDialogOptions, lossesOf } from "./confirm-dialog.logic.ts"

/** The title asks, the description says whether it can come back, and Cancel comes first, with the focus. */
export const ConfirmDialog = <M>(Ui: Kit<M>, o: ConfirmDialogOptions<M>) => {
  const { confirm, dialog } = confirmDialog(o)
  const losses = lossesOf(o)
  return Ui.Dialog(
    dialog,
    Ui.Stack({ gap: 4 }).children(
      losses.length > 0 && Ui.CheckList({ items: losses, icons: losses.map(() => "close") }),
      o.error !== undefined && Ui.StatusLine({ words: o.error })
    ),
    [Ui.Pressable(confirm)]
  )
}
