import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { grow, Heading, Mark, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { layout, radius, space } from "@tutor/design-system/tokens"
import type { View } from "effect/ui"
import { PassageNote } from "../passage-note/passage-note.native.ts"
import { isPicking, type PassageLine, passageLines, type PassageOptions, type PassageSegment } from "./passage.logic.ts"

/** Wide enough for "344e", and for a thumb. */
const MARGIN = layout.touchTarget

const EDGE = 2

/**
 * The ring around a selection, one unit at a time. Where units meet there's no
 * edge, and padding stands in for it, so selecting moves nothing.
 */
const unitStyle = ({ selected }: PassageLine<unknown>): Native.ViewStyle => {
  const [first, last] = [selected?.first === true, selected?.last === true]
  return {
    flexDirection: "row",
    gap: space[2],
    paddingTop: space[2] + (first ? 0 : EDGE),
    paddingBottom: space[2] + (last ? 0 : EDGE),
    paddingRight: space[2],
    borderColor: selected === undefined ? "transparent" : color.text,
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

const marked = <M>(
  h: Native.Tags<M>,
  text: string,
  [outer, ...inner]: PassageSegment["signals"]
): string | View.Content<M, never> => (outer === undefined ? text : Mark(h, outer).children(marked(h, text, inner)))

const line = <M>(h: Native.Tags<M>, o: PassageLine<M>, picking: boolean) => {
  const { current, onPress, selected, unit } = o
  const label = Text(h, { role: "small", tone: current ? "default" : "muted", numeric: true })
    .style({ lineHeight: 32, textAlign: "center", ...(current ? { fontWeight: "600" } : {}) })
    .children(unit.ref)
  const words = Text(h, { role: "reading" }).children(o.segments.map(({ signals, text }) => marked(h, text, signals)))
  const button = (onPressed: M, name: string) =>
    KitPressable(h, { onPress: onPressed, props: { pressedStyle } }).props({
      role: "button",
      accessible: true,
      accessibilityLabel: name,
      accessibilityState: { selected: selected !== undefined }
    })
  return [
    o.heading !== undefined &&
      Heading(h, 3)
        .key(`heading-${unit.ref}`)
        .style({ marginTop: space[5], marginBottom: space[2], marginLeft: MARGIN + space[2] })
        .children(o.heading),
    onPress !== undefined && picking
      ? button(onPress, `Select ${unit.ref}. ${unit.text}`)
          .key(unit.ref)
          .style(unitStyle(o))
          .children(h.view.style({ width: MARGIN }).children(label), grow(h.view).children(words))
      : h.view
          .key(unit.ref)
          .style(unitStyle(o))
          .children(
            onPress === undefined
              ? h.view.style({ width: MARGIN }).children(label)
              : button(onPress, `Select ${unit.ref}`).style({ width: MARGIN }).children(label),
            grow(h.view).children(words)
          ),
    (o.notes.length > 0 || o.actions.length > 0) &&
      Stack(h, { gap: 3 })
        .key(`under-${unit.ref}`)
        .style({ paddingTop: space[2], paddingBottom: space[3], paddingLeft: MARGIN + space[2] })
        .children(
          o.actions.length > 0 &&
            Row(h, { gap: 2, wrap: true }).children(
              o.actions.map((action) => Pressable(h, { size: "small", ...action }).key(action.label))
            ),
          o.notes.map((note) => PassageNote(h, note))
        )
  ]
}

/** VoiceOver reads a unit as one, so it isn't told which words are marked. The tutor's words say what they are. */
export const Passage = <M>(h: Native.Tags<M>, o: PassageOptions<M>) =>
  h.view
    .key(o.key)
    .props({ role: "group", accessibilityLabel: `Passage from ${o.source}` })
    .children(passageLines(o).flatMap((each) => line(h, each, isPicking(o))))
