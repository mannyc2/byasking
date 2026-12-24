import type { Native } from "@effect/ui-native"
import { grow, Menu } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { itemMenu, type ItemMenuOptions } from "./item-menu.logic.ts"

/**
 * The button sits beside the thing, where a thumb can't press the thing by
 * mistake, and far enough off that an accepted node's check stays clear of it.
 */
export const ItemMenu = <M, R = never>(
  h: Native.Tags<M>,
  o: ItemMenuOptions<M>,
  content: Native.NoTextInput<M, R>,
  /** `start` is for a thing longer than a few lines, whose menu belongs beside its heading. */
  { align = "center" }: { readonly align?: "center" | "start" } = {}
) =>
  h.view
    .key(o.key)
    .style({ flexDirection: "row", alignItems: align === "start" ? "flex-start" : "center", gap: space[3] })
    .children(grow(h.view).children(content), Menu(h, itemMenu(o)))
