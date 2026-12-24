import type { ScreenKit } from "../kit/kit.ts"
import { versionActions, type VersionNoticeOptions, versionTitle } from "./version-notice.logic.ts"

export const VersionNotice = <M>(Ui: ScreenKit<M>, o: VersionNoticeOptions<M>) =>
  Ui.Panel(
    { title: versionTitle, level: 3, tone: "tint", detail: o.kept },
    o.changes.length > 0 ? Ui.CheckList({ items: o.changes, icons: o.changes.map(() => "plus") }) : undefined,
    {
      lead: Ui.Tile({ icon: "courses", tone: "solid" }),
      foot: Ui.Row({ gap: 2, wrap: true }).children(
        versionActions(o).map((action) => Ui.Pressable(action).key(action.emphasis ?? "switch"))
      )
    }
  )
