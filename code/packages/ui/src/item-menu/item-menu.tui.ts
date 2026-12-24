import type { OpenTui } from "@effect/ui-opentui"
import { grow, Menu } from "@tutor/design-system/tui"
import { itemMenu, type ItemMenuOptions } from "./item-menu.logic.ts"

/** The button sits beside the thing, so the keyboard reaches it right after. */
export const ItemMenu = <M, R = never>(h: OpenTui.Tags<M>, o: ItemMenuOptions<M>, content: OpenTui.NoTextInput<M, R>) =>
  h.box
    .key(o.key)
    .style({ flexDirection: "row", alignItems: "flex-start", columnGap: 1, flexShrink: 0 })
    .children(grow(h.box).style({ flexDirection: "column" }).children(content), Menu(h, itemMenu(o)))

/** A thing with its menu while it has one, and on its own otherwise. */
export const withMenu = <M, R = never>(
  h: OpenTui.Tags<M>,
  menu: ItemMenuOptions<M> | undefined,
  content: OpenTui.NoTextInput<M, R>
) => (menu === undefined ? content : ItemMenu(h, menu, content))
