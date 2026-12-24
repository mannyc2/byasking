import * as Ios from "@tutor/design-system/native"
import { Menu } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

export const menuExhibit = defineExhibit({
  id: "menu",
  title: "Menu",
  group: "Overlays",
  summary:
    "A few things to do to one thing, behind a small button. On a phone app they open at the foot of the screen.",
  code: ['Menu(h, { key, label: "Actions for Plato\'s Meno", open, items, onToggle, onPick })'],
  states: {
    closed: ["Closed", "The button's name says what it's the menu of."],
    open: ["Open", "Arrow keys, a first letter, Enter and Escape all work."]
  },
  defaultViewport: "phone",
  coversPage: true,
  ...composed(({ draw, Row, Text }, ctx) =>
    Row({ justify: "between" }).children(
      Text().children("Plato's Meno"),
      draw(Menu<Sync, string>, Ios.Menu, {
        key: ctx.key("menu"),
        label: "Actions for Plato's Meno",
        open: ctx.state === "open",
        items: [
          { value: "rename", label: "Rename" },
          { value: "pause", label: "Pause reviews" },
          { value: "remove", label: "Remove" }
        ],
        onToggle: (open) => ctx.to(open ? "open" : "closed"),
        onPick: () => ctx.to("closed")
      })
    )
  )
})
