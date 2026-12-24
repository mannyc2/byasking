import * as Ios from "@tutor/design-system/native"
import type { ScrollOptions } from "@tutor/design-system/options"
import { Scroll, Stack, Text } from "@tutor/design-system/web"
import { axis, type Ctx, defineExhibit } from "../core/define.ts"

const passage = [
  "Meno asks how he can look for a thing when he doesn't know what it is.",
  "Socrates answers with a story: the soul has seen everything before it was born.",
  "So learning is recollection, and nothing stops a man who remembers one thing from finding the rest.",
  "To show it, he calls over a boy who has never been taught geometry.",
  "The boy says at first that a square of twice the area has sides of twice the length.",
  "He sees that he was wrong, and then he finds the side that is right.",
  "Nobody told him the answer. He was only asked."
]

const scroll = (ctx: Ctx): ScrollOptions & { readonly axis: "down" | "across" } => ({
  label: "The story so far",
  axis: ctx.option("axis", ["down", "across"])
})

export const scrollExhibit = defineExhibit({
  id: "scroll",
  title: "Scroll",
  group: "Primitives",
  summary: "Content that scrolls inside the page. It has a name and takes focus, so the keyboard can reach its end.",
  code: ['Scroll(h, { label: "The story so far" }).children(...)', 'Scroll(h, { label: "Steps", axis: "across" })'],
  variants: [axis("axis", "Scrolls", { down: "Down", across: "Across" })],
  states: {
    more: ["More than fits", "Press Tab to stop on it, then use the arrow keys."]
  },
  defaultViewport: "phone",
  renderWeb: (h, ctx) => {
    const shown = scroll(ctx)
    const lines = passage.map((line) => Text(h, { role: "reading" }).class("g-scroll-line").key(line).children(line))
    return Scroll(h, shown)
      .class("g-scroll")
      .children(shown.axis === "across" ? lines : Stack(h, { gap: 3 }).children(lines))
  },
  renderNative: (h, ctx) => {
    const shown = scroll(ctx)
    return Ios.Scroll(h, shown)
      .style({ maxHeight: 220 })
      .children(
        passage.map((line) =>
          h.view
            .key(line)
            .style(shown.axis === "across" ? { width: 240, paddingRight: 16 } : { paddingBottom: 12 })
            .children(Ios.Text(h, { role: "reading" }).children(line))
        )
      )
  }
})
