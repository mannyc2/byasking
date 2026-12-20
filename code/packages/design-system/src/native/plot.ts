/** Small charts, drawn with views. */
import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import {
  type Bar,
  barHeights,
  type BarPlotOptions,
  fractionOf,
  labelSide,
  type LinePlotOptions,
  PLOT_HEIGHT
} from "../options/plot.ts"
import { radius, space } from "../tokens.ts"
import { Measured, strokes } from "./stroke.ts"
import { color, hue, ink, kitHelper, pressedStyle, textStyle } from "./theme.ts"

const FOOT = 24
const DOT = 12
/** Room for a label to hang in, centred on its value. */
const LABEL = 120

const small = { ...textStyle.small, color: color.textMuted }

const box = { position: "absolute", width: LABEL } as const

/** A box that sits on, after or before `x`, so its text can be as long as it needs. */
const hang = (x: number, at: number): Native.ViewStyle => {
  const side = labelSide(at)
  if (side === "start") return { ...box, left: x }
  if (side === "end") return { ...box, left: x - LABEL, alignItems: "flex-end" }
  return { ...box, left: x - LABEL / 2, alignItems: "center" }
}

/** The same under a bar, which is narrower than its words. */
const under = (at: number): Native.ViewStyle => {
  const side = labelSide(at)
  if (side === "start") return { ...box, left: 0 }
  if (side === "end") return { ...box, right: 0, alignItems: "flex-end" }
  return { ...box, left: "50%", marginLeft: -LABEL / 2, alignItems: "center" }
}

export const LinePlot = <M>(h: Native.Tags<M>, o: LinePlotOptions) => {
  const height = o.height ?? PLOT_HEIGHT
  const across = (x: number) => fractionOf(x, o.x.from, o.x.to)
  const top = (y: number) => (1 - fractionOf(y, o.y.from, o.y.to)) * height
  // Until its first layout the area is 0 wide, and everything placed across it would pile up at the left.
  const placed = (width: number) => [
    o.now !== undefined &&
      h.view.key("now").style({
        position: "absolute",
        left: across(o.now.at) * width,
        top: 0,
        bottom: 0,
        width: 1,
        backgroundColor: color.text
      }),
    o.now !== undefined &&
      h.view
        .key("now-label")
        .style({ ...hang(across(o.now.at) * width, across(o.now.at)), top: -FOOT })
        .children(h.text.style({ ...small, color: color.text }).children(o.now.label)),
    ...strokes(
      h,
      o.points.map(({ x, y }) => ({ left: across(x) * width, top: top(y) })),
      { color: color.text, thickness: 2 }
    ),
    ...(o.marks ?? []).map((mark, i) => {
      const edge = mark.attention === true ? hue.attention.line : color.text
      return h.view.key(`mark-${i}`).style({
        position: "absolute",
        left: across(mark.x) * width - DOT / 2,
        top: top(mark.y) - DOT / 2,
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        borderWidth: 2,
        borderColor: edge,
        // A ring stays open with the highlighter on, as it does on the web.
        backgroundColor: mark.form === "ring" ? color.surface : edge
      })
    })
  ]
  const area = (width: number) =>
    h.view.style({ height, borderBottomWidth: 1, borderBottomColor: ink.grid }).children(
      o.target !== undefined &&
        h.view.key("target").style({
          position: "absolute",
          left: 0,
          right: 0,
          top: top(o.target.at),
          height: 1,
          backgroundColor: color.lineStrong
        }),
      width > 0 && placed(width)
    )
  return h.view
    .props({ accessible: true, role: "img", accessibilityLabel: o.label })
    .style({ flexDirection: "row", gap: 6, paddingTop: o.now === undefined ? 0 : FOOT })
    .children(
      Measured(kitHelper(h), {
        view: ({ frame, width }) =>
          frame(h.view.style({ flexGrow: 1, flexShrink: 1, flexBasis: 0 })).children(
            area(width),
            o.ticks !== undefined &&
              h.view.style({ height: FOOT }).children(
                width > 0 &&
                  o.ticks.map(({ at, label }, i) =>
                    h.view
                      .key(`${i}:${label}`)
                      .style({ ...hang(across(at) * width, across(at)), top: space[1] })
                      .children(h.text.style(small).children(label))
                  )
              )
          )
      }),
      o.target !== undefined &&
        // No height of its own, so the words centre on the rule at any text size.
        h.view
          .style({ height: 0, marginTop: top(o.target.at), justifyContent: "center" })
          .children(h.text.style(small).children(o.target.label))
    )
}

/** Each bar is a button when the page can say more about it. */
export const BarPlot = <M>(h: Native.Tags<M>, o: BarPlotOptions<M>) => {
  const { onPick } = o
  const heights = barHeights(o.bars)
  const draw = (bar: Bar, i: number) => {
    const picked = bar.key === o.picked
    const base =
      onPick === undefined
        ? h.view.prop("role", "img")
        : KitPressable(h, { onPress: onPick(bar.key), props: { pressedStyle } }).prop("role", "button")
    return base
      .key(bar.key)
      .props({
        accessible: true,
        accessibilityLabel: bar.words,
        // Only a bar that can be pressed can be the one picked.
        accessibilityState: onPick === undefined ? undefined : { selected: picked }
      })
      .style({ flexGrow: 1, flexShrink: 1, flexBasis: 0 })
      .children(
        h.view
          .style({
            height: o.height ?? PLOT_HEIGHT,
            justifyContent: "flex-end",
            paddingHorizontal: 2,
            borderBottomWidth: picked ? 2 : 1,
            borderBottomColor: picked ? color.text : ink.grid,
            ...(picked ? { backgroundColor: ink.grid } : {})
          })
          .children(
            h.view.style({
              height: `${(heights[i] ?? 0) * 100}%`,
              borderTopLeftRadius: radius[1],
              borderTopRightRadius: radius[1],
              backgroundColor: bar.current === true ? color.text : ink.bar
            })
          ),
        h.view
          .style({ height: FOOT })
          .children(
            h.view
              .style({ ...under(i / Math.max(1, o.bars.length - 1)), top: space[1] })
              .children(
                h.text
                  .style({ ...small, ...(bar.current === true ? { color: color.text, fontWeight: "500" } : {}) })
                  .children(bar.tick ?? "")
              )
          )
      )
  }
  return h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({ flexDirection: "row", gap: 2 })
    .children(o.bars.map(draw))
}
