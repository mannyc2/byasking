import type { Html } from "effect/ui/html"
import { Menu as KitMenu } from "effect/ui/kit"
import { menuName, type MenuOptions } from "../options/menu.ts"
import { glyph } from "./icon.ts"

/** Things to do, on the kit Menu: arrow keys, typing a first letter, Escape, and presses outside. */
export const Menu = <M, V extends string>(h: Html.H<M>, o: MenuOptions<M, V>) =>
  KitMenu(h, {
    key: o.key,
    props: {
      open: o.open,
      items: o.items,
      side: "bottom",
      align: "end",
      sideOffset: 6
    },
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
              .attrs({
                "data-emphasis": o.trigger?.emphasis ?? "plain",
                "data-size": "small"
              })
              .attr("data-icon-only", o.trigger?.label === undefined ? "" : undefined)
              .attrs({ "aria-label": menuName(o), title: o.label })
          })
          .children(
            o.trigger?.icon === undefined
              ? o.trigger?.label === undefined && glyph(h, "more")
              : glyph(h, o.trigger.icon),
            o.trigger?.label !== undefined && [
              h.span.class("p-menu-words").key("words").children(o.trigger.label),
              h.span.class("p-menu-down").key("down").children(glyph(h, "down"))
            ]
          ),
        menu.positioner(h.div.class("p-menu-positioner")).children(
          menu.popup(h.div.class("p-float p-menu")).children(
            o.items.map(({ detail, icon, label, picked, value }) =>
              menu
                .item({
                  element: h.div
                    .class("p-menu-item")
                    .attr("data-picked", picked === true ? "" : undefined)
                    // The name is the words alone. What it does comes after it, and so does that it's the one in use.
                    .attrs({
                      "aria-label": detail === undefined ? undefined : label,
                      "aria-description": detail,
                      "aria-current": picked === true ? "true" : undefined
                    }),
                  value
                })
                .children(
                  icon !== undefined && glyph(h, icon),
                  h.span
                    .class("p-menu-item-words")
                    .children(label, detail !== undefined && h.span.class("p-menu-detail").children(detail)),
                  picked === true && glyph(h, "check")
                )
            )
          )
        )
      )
  })
