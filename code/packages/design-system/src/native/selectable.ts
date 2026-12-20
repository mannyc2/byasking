/** Picking a stretch of a text on iOS, a press at a time. */
import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { pressHint, pressSpan, type SelectableOptions, selectedEdges, selectedWords } from "../options/selectable.ts"
import { layout, radius, space } from "../tokens.ts"
import { Announce } from "./scroll.ts"
import { color, pressedStyle } from "./theme.ts"

const EDGE = 2

/**
 * The ring around what's picked, one unit at a time. Where units meet there's
 * no edge, and padding stands in for it, so picking moves nothing.
 */
const unitLook = (edges: ReturnType<typeof selectedEdges>): Native.ViewStyle => {
  const [first, last] = [edges?.first === true, edges?.last === true]
  return {
    minHeight: layout.touchTarget,
    justifyContent: "center",
    paddingTop: space[2] + (first ? 0 : EDGE),
    paddingBottom: space[2] + (last ? 0 : EDGE),
    paddingHorizontal: space[3],
    borderColor: edges === undefined ? "transparent" : color.text,
    borderLeftWidth: EDGE,
    borderRightWidth: EDGE,
    borderTopWidth: first ? EDGE : 0,
    borderBottomWidth: last ? EDGE : 0,
    borderTopLeftRadius: first ? radius[2] : 0,
    borderTopRightRadius: first ? radius[2] : 0,
    borderBottomLeftRadius: last ? radius[2] : 0,
    borderBottomRightRadius: last ? radius[2] : 0
  }
}

/**
 * A text the learner can pick from, a unit at a time or from one to another.
 * `draw` gives what's in a unit, which VoiceOver reads as one thing, with
 * what a press would pick after it.
 */
export const Selectable = <M>(
  h: Native.Tags<M>,
  o: SelectableOptions<M>,
  draw: (ref: string) => Native.NoTextInput<M>
) => {
  const disabled = o.disabled ?? false
  return h.view
    .key(o.key)
    .props({ role: "group", accessibilityLabel: o.label })
    .children(
      o.refs.map((ref) => {
        const edges = selectedEdges(o.selected, ref, o.refs)
        return KitPressable(h, {
          onPress: o.onSelect(pressSpan(o.selected, ref, o.refs)),
          props: { disabled, pressedStyle }
        })
          .key(ref)
          .props({
            role: "button",
            accessible: true,
            accessibilityHint: disabled ? undefined : pressHint(o.selected, ref, o.refs),
            accessibilityState: { selected: edges !== undefined, disabled }
          })
          .style(unitLook(edges))
          .children(draw(ref))
      }),
      Announce(h, { key: `${o.key}:said`, text: selectedWords(o.selected, o.refs) })
    )
}
