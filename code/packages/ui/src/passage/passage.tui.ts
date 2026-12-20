import type { OpenTui } from "@effect/ui-opentui"
import {
  attribute,
  color,
  grow,
  Heading,
  Mark,
  pressable,
  Pressable,
  pressEdges,
  Row,
  Stack,
  Text
} from "@tutor/design-system/tui"
import type { View } from "effect/ui"
import { PassageNote } from "../passage-note/passage-note.tui.ts"
import { type PassageLine, passageLines, type PassageOptions, type PassageSegment } from "./passage.logic.ts"

/** Wide enough for "344e" and the space after it. */
const MARGIN = 7

const marked = <M>(
  h: OpenTui.Tags<M>,
  text: string,
  [outer, ...inner]: PassageSegment["signals"]
): string | View.Content<M, never> => (outer === undefined ? text : Mark(h, outer).children(marked(h, text, inner)))

/**
 * A unit, with its reference in the margin. One that can be picked takes the keyboard as a whole, and while it's
 * picked there's ink down both its sides and its reference is bold.
 */
const line = <M>(h: OpenTui.Tags<M>, o: PassageLine<M>) => {
  const { current, onPress, selected, unit } = o
  const strong = current || selected !== undefined
  return [
    o.heading !== undefined &&
      h.box
        .key(`heading-${unit.ref}`)
        .style({ paddingTop: 1, paddingLeft: MARGIN + 1 })
        .children(Heading(h, 3).children(o.heading)),
    pressable(h, onPress)
      .key(unit.ref)
      .attr("aria-label", `Select ${unit.ref}`)
      .attr("aria-selected", String(selected !== undefined))
      .focused(current && onPress !== undefined)
      .style({ ...pressEdges(selected !== undefined), flexDirection: "row", flexShrink: 0 })
      .children(
        h.text
          .style({
            width: MARGIN,
            flexShrink: 0,
            fg: strong ? color.text : color.textMuted,
            attributes: strong ? attribute.bold : attribute.none
          })
          .children(unit.ref),
        grow(h.box).children(
          Text(h, { role: "reading" }).children(o.segments.map(({ signals, text }) => marked(h, text, signals)))
        )
      ),
    (o.notes.length > 0 || o.actions.length > 0) &&
      Stack(h, { gap: 3 })
        .key(`under-${unit.ref}`)
        .style({ paddingLeft: MARGIN + 1, paddingBottom: 1 })
        .children(
          o.actions.length > 0 &&
            Row(h, { gap: 2, wrap: true }).children(o.actions.map((action) => Pressable(h, action).key(action.label))),
          o.notes.map((note) => PassageNote(h, note))
        )
  ]
}

export const Passage = <M>(h: OpenTui.Tags<M>, o: PassageOptions<M>) =>
  Stack(h)
    .key(o.key)
    .attr("aria-label", `Passage from ${o.source}`)
    .children(passageLines(o).flatMap((each) => line(h, each)))
