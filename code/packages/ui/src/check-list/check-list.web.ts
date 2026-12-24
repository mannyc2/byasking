import { Icon, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { checkListLines, type CheckListOptions } from "./check-list.logic.ts"

export const CheckList = <M>(h: Html.H<M>, o: CheckListOptions) =>
  h.ul
    .class("c-checks")
    .children(
      checkListLines(o).map(({ icon, words }) =>
        h.li.key(words).children(Icon(h, { name: icon, tone: "quiet" }), Text(h).children(words))
      )
    )
