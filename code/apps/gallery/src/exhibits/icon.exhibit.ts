import * as Ios from "@tutor/design-system/native"
import { type IconName, icons, type Tone } from "@tutor/design-system/options"
import type { TypeRole } from "@tutor/design-system/tokens"
import { Grid, Icon, Row, Span } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const names = Object.keys(icons) as ReadonlyArray<IconName>

const look = (ctx: RenderContext<unknown>): { readonly role: TypeRole; readonly tone: Tone } => {
  const role = variantValue(ctx.variants, "role", "body")
  return {
    role: role === "small" || role === "heading" ? role : "body",
    tone: variantValue(ctx.variants, "tone", "default") === "muted" ? "muted" : "default"
  }
}

export const iconExhibit = defineExhibit({
  id: "icon",
  title: "Icon",
  group: "Primitives",
  kind: "primitive",
  summary:
    "One small set. Each takes the size of the text beside it, and screen readers skip it unless it has a label.",
  code: ['Icon(h, { name: "lock", tone: "muted" })', 'Icon(h, { name: "lock", label: "Not shared" })'],
  variants: [
    {
      key: "role",
      label: "Text beside it",
      defaultValue: "body",
      options: [
        { value: "small", label: "Small" },
        { value: "body", label: "Body" },
        { value: "heading", label: "Heading" }
      ]
    },
    {
      key: "tone",
      label: "Tone",
      defaultValue: "default",
      options: [
        { value: "default", label: "Ink" },
        { value: "muted", label: "Muted" }
      ]
    }
  ],
  states: [{ id: "all", label: "The whole set", description: "iOS draws the SF Symbol with the same meaning." }],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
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
