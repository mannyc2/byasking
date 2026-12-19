import * as Ios from "@tutor/design-system/native"
import type { SheetSize } from "@tutor/design-system/options"
import { Facts, Pressable, Sheet, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const passage =
  "And how will you inquire into a thing when you are wholly ignorant of what it is? Even if you happen to bump right into it, how will you know it is the thing you didn't know?"

const facts = [
  { label: "Work", value: "Plato, Meno" },
  { label: "Translator", value: "G. M. A. Grube" },
  { label: "Passage", value: "80d" }
]

const options = <M>(ctx: RenderContext<M>) => ({
  key: `source:${ctx.instance}`,
  open: ctx.state !== "closed",
  title: "Where this comes from",
  beside: ctx.surface === "web-desktop",
  sizes: {
    size: ctx.state === "large" ? ("large" as const) : ("medium" as const),
    onResize: (size: SheetSize) => ctx.onSync({ state: size })
  },
  onClose: ctx.onSync({ state: "closed" })
})

const trigger = <M>(ctx: RenderContext<M>) => ({ label: "Show the source", onPress: ctx.onSync({ state: "medium" }) })

export const sheetExhibit = defineExhibit({
  id: "sheet",
  title: "Sheet",
  group: "Overlays",
  kind: "primitive",
  summary:
    "More about what's on the page. It comes up from the foot of a phone, and sits beside the page on a desktop.",
  code: ['Sheet(h, { key, open, title: "Where this comes from", beside, sizes, onClose }, content)'],
  variants: [],
  states: [
    { id: "closed", label: "Closed", description: "The page as it was." },
    { id: "medium", label: "Open", description: "Half the screen on a phone. Beside the page, the page stays in use." },
    { id: "large", label: "Dragged up", description: "Drag or press the grip. On iOS it's full height for now." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) =>
    Stack(h, { align: "start" }).children(
      Pressable(h, trigger(ctx)),
      Sheet(
        h,
        options(ctx),
        Stack(h, { gap: 5 }).children(
          Facts(h, { layout: "rows" }, facts),
          Text(h, { role: "reading" }).children(passage)
        )
      )
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { align: "start" }).children(
      Ios.Pressable(h, trigger(ctx)),
      Ios.Sheet(
        h,
        options(ctx),
        Ios.Stack(h, { gap: 5 }).children(
          Ios.Facts(h, { layout: "rows" }, facts),
          Ios.Text(h, { role: "reading" }).children(passage)
        )
      )
    )
})
