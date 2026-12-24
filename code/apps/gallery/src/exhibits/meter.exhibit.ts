import * as Ios from "@tutor/design-system/native"
import type { MeterOptions } from "@tutor/design-system/options"
import { Meter } from "@tutor/design-system/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const levels = [
  "Not started",
  "Recognises it",
  "Recalls it with help",
  "Explains it unaided",
  "Uses it somewhere new",
  "Teaches it back"
]

/** The level meter, then how much of a course is done. */
const meters = (ctx: Ctx): readonly [level: MeterOptions, course: MeterOptions] => {
  const level = ctx.state === "empty" ? 0 : ctx.state === "top" ? 5 : 3
  const done = ctx.state === "empty" ? 0 : ctx.state === "top" ? 12 : 6
  const size = ctx.option("size", ["inline", "full", "glyph"])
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
  summary: "A value against a range, in ink, with words for what it means. Steps for a level, one bar for a share.",
  code: [
    'Meter(h, { label: "Recollection", value: 3, max: 5, steps: true, words: "Explains it unaided" })',
    'Meter(h, { label: "Meno", value: 6, max: 12, words: "6 of 12 skills", size: "full" })'
  ],
  variants: [axis("size", "Size", { inline: "End of a row", full: "Full width", glyph: "Glyph, for a map" })],
  states: {
    middle: ["Part way", "Three steps of five, and half a course."],
    empty: ["Nothing yet", "Every step empty. It's still drawn, so the range shows."],
    top: ["Full", "Every step filled. Nothing celebrates."],
    target: ["With a target", "A notch marks the level to reach. It's never dashed."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Row, Span, Stack }, ctx) =>
    Stack({ gap: 6 }).children(
      meters(ctx).map((meter) => {
        const full = meter.size === "full"
        const holder = full ? Stack({ gap: 3 }) : Row({ gap: 4, justify: "between" })
        return holder
          .key(meter.label)
          .children(Span(full ? { role: "subheading" } : {}).children(meter.label), draw(Meter<Sync>, Ios.Meter, meter))
      })
    )
  )
})
