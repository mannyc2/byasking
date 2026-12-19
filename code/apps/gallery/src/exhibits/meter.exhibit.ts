import * as Ios from "@tutor/design-system/native"
import type { MeterOptions } from "@tutor/design-system/options"
import { Meter, Row, Span, Stack } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const levels = [
  "Not started",
  "Recognises it",
  "Recalls it with help",
  "Explains it unaided",
  "Uses it somewhere new",
  "Teaches it back"
]

const sizeOf = (ctx: RenderContext<unknown>): "inline" | "full" | "glyph" => {
  const size = variantValue(ctx.variants, "size", "inline")
  return size === "full" || size === "glyph" ? size : "inline"
}

/** The level meter, then how much of a course is done. */
const meters = (ctx: RenderContext<unknown>): readonly [level: MeterOptions, course: MeterOptions] => {
  const level = ctx.state === "empty" ? 0 : ctx.state === "top" ? 5 : 3
  const done = ctx.state === "empty" ? 0 : ctx.state === "top" ? 12 : 6
  const size = sizeOf(ctx)
  return [
    {
      label: "Recollection",
      value: level,
      max: 5,
      words: levels[level] ?? "",
      steps: true,
      size,
      ...(ctx.state === "target" ? { target: 4 } : {})
    },
    { label: "Meno", value: done, max: 12, words: `${done} of 12 skills`, size }
  ]
}

export const meterExhibit = defineExhibit({
  id: "meter",
  title: "Meter",
  group: "Primitives",
  kind: "primitive",
  summary: "A value against a range, in ink, with words for what it means. Steps for a level, one bar for a share.",
  code: [
    'Meter(h, { label: "Recollection", value: 3, max: 5, steps: true, words: "Explains it unaided" })',
    'Meter(h, { label: "Meno", value: 6, max: 12, words: "6 of 12 skills", size: "full" })'
  ],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "inline",
      options: [
        { value: "inline", label: "End of a row" },
        { value: "full", label: "Full width" },
        { value: "glyph", label: "Glyph, for a map" }
      ]
    }
  ],
  states: [
    { id: "middle", label: "Part way", description: "Three steps of five, and half a course." },
    { id: "empty", label: "Nothing yet", description: "Every step empty. It's still drawn, so the range shows." },
    { id: "top", label: "Full", description: "Every step filled. Nothing celebrates." },
    { id: "target", label: "With a target", description: "A notch marks the level to reach. It's never dashed." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 6 }).children(
      meters(ctx).map((meter) =>
        sizeOf(ctx) === "full"
          ? Stack(h, { gap: 3 })
              .key(meter.label)
              .children(Span(h, { role: "subheading" }).children(meter.label), Meter(h, meter))
          : Row(h, { gap: 4, justify: "between" })
              .key(meter.label)
              .children(Span(h).children(meter.label), Meter(h, meter))
      )
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 6 }).children(
      meters(ctx).map((meter) =>
        sizeOf(ctx) === "full"
          ? Ios.Stack(h, { gap: 3 })
              .key(meter.label)
              .children(Ios.Text(h, { role: "subheading" }).children(meter.label), Ios.Meter(h, meter))
          : Ios.Row(h, { gap: 4, justify: "between" })
              .key(meter.label)
              .children(Ios.Text(h).children(meter.label), Ios.Meter(h, meter))
      )
    )
})
