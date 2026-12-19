import { Menu } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { itemMenu, type ItemMenuOptions } from "./item-menu.logic.ts"

/** The button sits in the thing's corner. With a mouse it shows on hover and on focus; on a touch screen, always. */
export const ItemMenu = <M>(h: Html.H<M>, o: ItemMenuOptions<M>, content: View.Content<M, never>) =>
  h.div
    .class("c-item")
    .key(o.key)
    .attr("data-open", o.open ? "" : undefined)
    .children(content, h.span.class("c-item-menu").children(Menu(h, itemMenu(o))))
