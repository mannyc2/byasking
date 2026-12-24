import { Icon } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { TileOptions } from "./tile.logic.ts"

export const Tile = <M>(h: Html.H<M>, { icon, size = "regular", tone = "tint" }: TileOptions) =>
  h.span
    .class("c-tile")
    .attrs({ "data-size": size, "data-tone": tone, "aria-hidden": "true" })
    .children(Icon(h, { name: icon, role: size === "large" ? "heading" : "body" }))
