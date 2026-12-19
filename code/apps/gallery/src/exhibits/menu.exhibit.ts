import * as Ios from "@tutor/design-system/native"
import type { MenuOptions } from "@tutor/design-system/options"
import { Menu, Row, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

type Action = "rename" | "pause" | "remove"

const menu = <M>(ctx: RenderContext<M>): MenuOptions<M, Action> => ({
  key: `menu:${ctx.instance}`,
  label: "Actions for Plato's Meno",
  open: ctx.state === "open",
  items: [
    { value: "rename", label: "Rename" },
    { value: "pause", label: "Pause reviews" },
    { value: "remove", label: "Remove" }
  ],
  onToggle: (open) => ctx.onSync({ state: open ? "open" : "closed" }),
  onPick: () => ctx.onSync({ state: "closed" })
})

export const menuExhibit = defineExhibit({
  id: "menu",
  title: "Menu",
  group: "Overlays",
  kind: "primitive",
  summary:
    "A few things to do to one thing, behind a small button. On a phone app they open at the foot of the screen.",
  code: ['Menu(h, { key, label: "Actions for Plato\'s Meno", open, items, onToggle, onPick })'],
  variants: [],
  states: [
    { id: "closed", label: "Closed", description: "The button's name says what it's the menu of." },
    { id: "open", label: "Open", description: "Arrow keys, a first letter, Enter and Escape all work." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => Row(h, { justify: "between" }).children(Text(h).children("Plato's Meno"), Menu(h, menu(ctx))),
  renderNative: (h, ctx) =>
    Ios.Row(h, { justify: "between" }).children(Ios.Text(h).children("Plato's Meno"), Ios.Menu(h, menu(ctx)))
})
