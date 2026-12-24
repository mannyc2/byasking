import { Menu } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { itemMenu, type ItemMenuOptions } from "./item-menu.logic.ts"

/** The button sits in the thing's corner. With a mouse it shows on hover and on focus; on a touch screen, always. */
export const ItemMenu = <M>(h: Html.H<M>, o: ItemMenuOptions<M>, content: View.Input<M>) =>
  h.div
    .class("c-item")
    .key(o.key)
    .attr("data-open", o.open ? "" : undefined)
    .children(content, h.span.class("c-item-menu").children(Menu(h, itemMenu(o))))

/** A thing with its menu while it has one, and on its own otherwise. */
export const withMenu = <M>(h: Html.H<M>, menu: ItemMenuOptions<M> | undefined, content: View.Input<M>) =>
  menu === undefined ? content : ItemMenu(h, menu, content)
