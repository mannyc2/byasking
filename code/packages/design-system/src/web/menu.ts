import type { Html } from "effect/ui/html"
import { Menu as KitMenu } from "effect/ui/kit"
import type { MenuOptions } from "../options/menu.ts"
import { glyph } from "./icon.ts"

/** Things to do, on the kit Menu: arrow keys, typing a first letter, Escape, and presses outside. */
export const Menu = <M, V extends string>(h: Html.H<M>, o: MenuOptions<M, V>) =>
  KitMenu(h, {
    key: o.key,
    props: { open: o.open, items: o.items, side: "bottom", align: "end", sideOffset: 6 },
    onEmit: (event) => {
      switch (event._tag) {
        case "RequestedOpen":
          return o.onToggle(true)
        case "RequestedClose":
          return o.onToggle(false)
        case "Picked": {
          const picked = o.items.find(({ value }) => value === event.value)
          return picked === undefined ? undefined : o.onPick(picked.value)
        }
        default:
          return undefined
      }
    },
    view: (menu) =>
      h.span.children(
        menu
          .trigger({
            element: h.button
              .class("p-press")
              .attrs({ "data-emphasis": "plain", "data-size": "small", "data-icon-only": "" })
              .attrs({ "aria-label": o.label, title: o.label })
          })
          .children(glyph(h, "more")),
        menu
          .positioner(h.div.class("p-menu-positioner"))
          .children(
            menu
              .popup(h.div.class("p-float p-menu"))
              .children(
                o.items.map(({ label, value }) =>
                  menu.item({ element: h.div.class("p-menu-item"), value }).children(label)
                )
              )
          )
      )
  })
