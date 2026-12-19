import type { Native } from "@effect/ui-native"
import { grow, Menu } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { itemMenu, type ItemMenuOptions } from "./item-menu.logic.ts"

/** The button sits beside the thing, where a thumb can't press the thing by mistake. */
export const ItemMenu = <M, R = never>(h: Native.Tags<M>, o: ItemMenuOptions<M>, content: Native.NoTextInput<M, R>) =>
  h.view
    .key(o.key)
    .style({ flexDirection: "row", alignItems: "center", gap: space[2] })
    .children(grow(h.view).children(content), Menu(h, itemMenu(o)))
