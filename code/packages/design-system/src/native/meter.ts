import type { Native } from "@effect/ui-native"
import { type MeterOptions, meterPercent, meterSteps } from "../options/meter.ts"
import { space } from "../tokens.ts"
import { Text } from "./text.ts"
import { color, ink } from "./theme.ts"

/** Height, gap and width of each size. A `full` meter has no width of its own: it fills its parent. */
const sizes = {
  inline: { height: 6, gap: 3, step: 14, bar: 72 },
  full: { height: 8, gap: 4, step: undefined, bar: undefined },
  glyph: { height: 8, gap: 1, step: undefined, bar: 16 }
} as const

const notch = <M>(h: Native.Tags<M>) =>
  h.view.style({
    position: "absolute",
    left: "50%",
    top: -6,
    width: 2,
    height: 4,
    marginLeft: -1,
    backgroundColor: color.text
  })

const Track = <M>(h: Native.Tags<M>, o: MeterOptions) => {
  const size = sizes[o.size ?? "inline"]
  const width = o.size === "glyph" ? 16 : undefined
  if (o.steps !== true) {
    return h.view
      .style({
        width: size.bar,
        height: size.height,
        borderRadius: size.height / 2,
        backgroundColor: ink.empty,
        overflow: "hidden"
      })
      .children(
        h.view.style({
          width: `${meterPercent(o)}%`,
          height: "100%",
          borderRadius: size.height / 2,
          backgroundColor: color.action
        })
      )
  }
  return h.view.style({ flexDirection: "row", gap: size.gap, width }).children(
    meterSteps(o).map((step, i) =>
      h.view
        .key(`step-${i}`)
        .style({
          height: size.height,
          borderRadius: o.size === "glyph" ? 1 : size.height / 2,
          backgroundColor: step.filled ? color.action : ink.empty,
          ...(size.step === undefined ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : { width: size.step })
        })
        .children(step.target && notch(h))
    )
  )
}

export const Meter = <M>(h: Native.Tags<M>, o: MeterOptions) => {
  const full = o.size === "full"
  return h.view
    .props({ accessible: true, role: "meter", accessibilityLabel: o.label, accessibilityValue: { text: o.words } })
    .style(full ? { gap: space[2] } : { flexDirection: "row", alignItems: "center", gap: space[2], flexShrink: 1 })
    .children(
      Track(h, o),
      o.size !== "glyph" && o.hideWords !== true && Text(h, { role: full ? "label" : "small" }).children(o.words)
    )
}
