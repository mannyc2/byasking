import * as Ios from "@tutor/design-system/native"
import { type IconName, icons, type Tone } from "@tutor/design-system/options"
import type { TypeRole } from "@tutor/design-system/tokens"
import { Grid, Icon, Row, Span } from "@tutor/design-system/web"
import { axis, type Ctx, defineExhibit } from "../core/define.ts"

const names = Object.keys(icons) as ReadonlyArray<IconName>

const look = (ctx: Ctx): { readonly role: TypeRole; readonly tone: Tone } => {
  const role = ctx.variants["role"] ?? "body"
  return {
    role: role === "small" || role === "heading" ? role : "body",
    tone: ctx.option("tone", ["default", "muted"])
  }
}

export const iconExhibit = defineExhibit({
  id: "icon",
  title: "Icon",
  group: "Primitives",
  summary:
    "One small set. Each takes the size of the text beside it, and screen readers skip it unless it has a label.",
  code: ['Icon(h, { name: "lock", tone: "muted" })', 'Icon(h, { name: "lock", label: "Not shared" })'],
  variants: [
    axis("role", "Text beside it", { small: "Small", body: "Body", heading: "Heading" }, "body"),
    axis("tone", "Tone", { default: "Ink", muted: "Muted" })
  ],
  states: {
    all: ["The whole set", "iOS draws the SF Symbol with the same meaning."]
  },
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const { role, tone } = look(ctx)
    return Grid(
      h,
      { gap: 4, min: 160 },
      names.map((name) =>
        Row(h, { gap: 2 }).key(name).children(Icon(h, { name, role, tone }), Span(h, { role, tone }).children(name))
      )
    )
  },
  renderNative: (h, ctx) => {
    const { role, tone } = look(ctx)
    return Ios.Grid(
      h,
      { gap: 4, cols: 2 },
      names.map((name) =>
        Ios.Row(h, { gap: 2 })
          .key(name)
          .children(Ios.Icon(h, { name, role, tone }), Ios.Text(h, { role, tone }).children(name))
      )
    )
  }
})
