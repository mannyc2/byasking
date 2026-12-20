/** The stage's parts as native views. */
import type { Native } from "@effect/ui-native"
import { boxShadow } from "@effect/ui-native/kit/Css"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { describeSignal, type Signal, signalHue, type State } from "../options/signal.ts"
import type { NodeOptions, PointOptions, SceneOptions, TrackOptions } from "../options/stage.ts"
import { opacity, radius, space } from "../tokens.ts"
import { color, hue, pressedStyle, textStyle } from "./theme.ts"

/** The stage's frame. Its label names the region; each part inside is read on its own. */
export const Scene = <M>(h: Native.Tags<M>, o: SceneOptions) =>
  h.view.props({ role: "region", accessibilityLabel: o.label }).style({
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius[3],
    padding: space[o.size === "compact" ? 4 : 5],
    minHeight: o.size === "compact" ? 0 : 320,
    gap: space[6]
  })

/** The scene's top line: where you are, the step, controls. */
export const SceneBar = <M>(h: Native.Tags<M>) =>
  h.view.style({ flexDirection: "row", alignItems: "center", gap: space[3] })

/** The scene's content, centred in the space left. */
export const SceneBody = <M>(h: Native.Tags<M>) =>
  h.view.style({ flexGrow: 1, justifyContent: "center", gap: space[5] })

interface NodeLook {
  readonly view?: Native.ViewStyle
  readonly text?: Native.TextStyle
}

const nodeForm = {
  agree: {
    view: {
      borderWidth: 2,
      borderColor: hue.agree.line
    }
  },
  conflict: { text: { textDecorationLine: "line-through", textDecorationColor: hue.conflict.line } },
  attention: { view: { backgroundColor: hue.attention.fill } },
  // Never filled, even when it is also one of the linked ideas (decision 23).
  own: { view: { backgroundColor: color.surface, borderWidth: 2, borderStyle: "dashed", borderColor: hue.own.line } }
} satisfies Record<State, NodeLook>

/** Rings outside the node's own outline, which belongs to its signal. The first in the list is drawn on top. */
const nodeRings = (o: NodeOptions<unknown>): Native.ViewStyle => {
  const agreed = o.signal?.state === "agree"
  const ring = (spreadDistance: number, ringColor: Native.Color) => ({
    offsetX: 0,
    offsetY: 0,
    spreadDistance,
    color: ringColor
  })
  if (!agreed && o.selected !== true) return {}
  const halo = ring(3, agreed ? hue.agree.fill : color.surface)
  return { boxShadow: boxShadow(o.selected === true ? [halo, ring(5, color.text)] : [halo]) }
}

const nodeLook = (o: NodeOptions<unknown>): Required<NodeLook> => {
  const drawn = o.signal?.link === undefined ? undefined : signalHue(o.signal)
  const form: NodeLook = o.signal?.state === undefined ? {} : nodeForm[o.signal.state]
  const view: Native.ViewStyle = {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.lineStrong,
    ...(drawn === undefined ? {} : { backgroundColor: hue[drawn].fill, borderWidth: 2, borderColor: hue[drawn].line }),
    ...form.view,
    ...nodeRings(o)
  }
  // A 2 px border takes a pixel from the padding, so nothing moves when it appears.
  const thicker = (view.borderWidth ?? 1) - 1
  return {
    view: { ...view, paddingVertical: space[3] - thicker, paddingHorizontal: space[4] - thicker },
    text: form.text ?? {}
  }
}

/** The check on an accepted node, so its ring never reads as selected. */
const AgreeCheck = <M>(h: Native.Tags<M>) =>
  h.view
    .prop("accessibilityElementsHidden", true)
    .style({
      position: "absolute",
      top: -9,
      right: -9,
      width: 18,
      height: 18,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 9,
      backgroundColor: hue.agree.line
    })
    .children(
      h.text
        .prop("allowFontScaling", false)
        .style({ ...textStyle.small, fontSize: 12, lineHeight: 18, fontWeight: "700", color: color.surface })
        .children("✓")
    )

export const Node = <M>(h: Native.Tags<M>, o: NodeOptions<M>) => {
  const look = nodeLook(o)
  const base = o.onPress === undefined ? h.view : KitPressable(h, { onPress: o.onPress, props: { pressedStyle } })
  return base
    .style({ ...look.view, borderRadius: radius[2], opacity: o.dimmed === true ? opacity.dimmed : 1 })
    .props({
      accessible: true,
      role: o.onPress === undefined ? undefined : "button",
      accessibilityLabel: o.label,
      accessibilityValue: { text: describeSignal(o.signal) },
      accessibilityState: { selected: o.selected }
    })
    .children(
      h.text
        .style({
          ...(o.reading === true
            ? { ...textStyle.reading, fontSize: 18, lineHeight: 29 }
            : { ...textStyle.body, fontSize: 17, lineHeight: 24 }),
          color: color.text,
          ...look.text
        })
        .children(o.label),
      o.signal?.state === "agree" && AgreeCheck(h)
    )
}

/** A bracket joining `count` equal columns above to one thing below. */
export const Join = <M>(h: Native.Tags<M>, count: number) =>
  h.view
    .prop("accessibilityElementsHidden", true)
    .style({
      height: space[6],
      // A bracket over none would divide by nothing.
      marginHorizontal: `${50 / Math.max(1, count)}%`,
      borderWidth: 1,
      borderTopWidth: 0,
      borderColor: color.lineStrong,
      borderBottomLeftRadius: radius[1],
      borderBottomRightRadius: radius[1]
    })
    .children(
      h.view.style({
        position: "absolute",
        left: "50%",
        bottom: -space[4] - 1,
        width: 1,
        height: space[4],
        backgroundColor: color.lineStrong
      })
    )

const DOT = 15

/** The line runs behind the points, through the middle of their dots. */
export const Track = <M>(h: Native.Tags<M>, o: TrackOptions) => {
  const vertical = o.axis === "vertical"
  const middle = (DOT - 1) / 2
  return h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({ flexDirection: vertical ? "column" : "row", gap: space[3] })
    .children(
      h.view.prop("accessibilityElementsHidden", true).style({
        position: "absolute",
        backgroundColor: color.lineStrong,
        ...(vertical ? { left: middle, top: 0, bottom: 0, width: 1 } : { left: 0, right: 0, top: middle, height: 1 })
      })
    )
}

const dotLook = (s: Signal | undefined): Native.ViewStyle => {
  const drawn = signalHue(s)
  if (drawn === undefined) return { backgroundColor: color.surface, borderColor: color.lineStrong }
  return drawn === "own"
    ? { backgroundColor: color.surface, borderColor: hue.own.line, borderStyle: "dashed" }
    : { backgroundColor: hue[drawn].fill, borderColor: hue[drawn].line }
}

export const Point = <M>(h: Native.Tags<M>, o: PointOptions = {}) =>
  h.view
    .props({ role: "listitem", accessibilityValue: { text: describeSignal(o.signal) } })
    .style({
      gap: space[2],
      ...(o.axis === "vertical"
        ? { paddingLeft: space[8] }
        : { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingTop: space[6] })
    })
    .children(
      h.view.style({
        position: "absolute",
        left: 0,
        top: 0,
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        borderWidth: 2,
        ...dotLook(o.signal)
      })
    )
