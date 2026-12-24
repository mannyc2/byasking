import { Icon, ScreenReaderOnly } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { MetaItem } from "./meta.logic.ts"

export const Meta = <M>(h: Html.H<M>, items: ReadonlyArray<MetaItem>) =>
  h.ul
    .class("c-meta")
    .children(
      items.map(({ icon, label, words }) =>
        h.li
          .key(`${label ?? ""}:${words}`)
          .children(
            icon !== undefined && Icon(h, { name: icon, role: "small", tone: "muted" }),
            h.span.children(label !== undefined && ScreenReaderOnly(h).children(`${label} `), words)
          )
      )
    )
