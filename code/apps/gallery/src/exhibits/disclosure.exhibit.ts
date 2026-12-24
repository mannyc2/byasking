import * as Ios from "@tutor/design-system/native"
import { Disclosure, Skeleton, Stack, Text } from "@tutor/design-system/web"
import { type Ctx, defineExhibit } from "../core/define.ts"

const options = (ctx: Ctx) => ({
  key: ctx.key("why"),
  label: "Why the tutor thinks this",
  open: ctx.state !== "closed",
  onToggle: (open: boolean) => ctx.to(open ? "open" : "closed")
})

const why = "You said the first premise holds, and then that half knowing is possible. Both can't be true."

export const disclosureExhibit = defineExhibit({
  id: "disclosure",
  title: "Disclosure and Skeleton",
  group: "Primitives",
  summary: "More, in place. While what's inside loads, a still skeleton holds its space so the page doesn't jump.",
  code: [
    'Disclosure(h, { key, label: "Where this came from", open, onToggle }, content)',
    'Skeleton(h, { role: "reading", lines: 3 })'
  ],
  states: {
    closed: ["Closed", "The label says what's inside, not what pressing does."],
    open: ["Open", "The page owns this, so a link can open it."],
    loading: ["Loading", "As many lines as the text will have. Nothing shimmers."]
  },
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    Disclosure(
      h,
      options(ctx),
      Stack(h).children(
        ctx.state === "loading"
          ? Skeleton(h, { role: "reading", lines: 3 })
          : Text(h, { role: "reading" }).children(why)
      )
    ),
  renderNative: (h, ctx) =>
    Ios.Disclosure(
      h,
      options(ctx),
      ctx.state === "loading"
        ? Ios.Skeleton(h, { role: "reading", lines: 3 })
        : Ios.Text(h, { role: "reading" }).children(why)
    )
})
