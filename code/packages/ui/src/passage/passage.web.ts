import { Heading, Mark, Pressable, Row, Span, Stack, Text } from "@tutor/design-system/web"
import { Schema } from "effect"
import { Component, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { PassageNote } from "../passage-note/passage-note.web.ts"
import { isPicking, type PassageLine, passageLines, type PassageOptions, type PassageSegment } from "./passage.logic.ts"

const Here = Html.ref("Passage.here", "span")

/** Brings the unit it's in into view as it arrives. A jump to another unit draws a new one there. */
const BroughtIntoView = Html.component({
  name: "PassageHere",
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: ($) => $.set(null).run(HtmlCommand.scrollIntoView(Here, () => Component.noop, { block: "center" })),
  update: ($) => $.model,
  view: (h) => h.span.ref(Here)
})

const marked = <M>(
  h: Html.H<M>,
  text: string,
  [outer, ...inner]: PassageSegment["signals"]
): string | View.Content<M, never> =>
  outer === undefined
    ? text
    : Mark(h, outer)
        .key("mark")
        .children(marked(h, text, inner))

const reference = <M>(h: Html.H<M>, { current, onPress, selected, unit }: PassageLine<M>) =>
  onPress === undefined
    ? Span(h, { role: "small", tone: "muted", numeric: true }).class("c-passage-ref").children(unit.ref)
    : h.button
        .class("c-passage-ref")
        .attrs({
          type: "button",
          "aria-label": `Select ${unit.ref}`,
          "aria-pressed": selected === undefined ? "false" : "true",
          "aria-current": current ? "location" : undefined
        })
        .on("click", onPress)
        .children(unit.ref)

const line = <M>(h: Html.H<M>, o: PassageLine<M>) => [
  o.heading !== undefined && Heading(h, 3).class("c-passage-heading").key(`heading-${o.unit.ref}`).children(o.heading),
  h.div
    .class("c-passage-unit")
    .key(o.unit.ref)
    .attrs({
      "data-current": o.current ? "" : undefined,
      "data-selected": o.selected === undefined ? undefined : "",
      "data-first": o.selected?.first === true ? "" : undefined,
      "data-last": o.selected?.last === true ? "" : undefined
    })
    .children(
      reference(h, o),
      Text(h, { role: "reading" })
        .class("c-passage-words")
        .children(
          o.segments.map(({ signals, text }, i) =>
            signals.length === 0 ? text : h.span.key(`part-${i}`).children(marked(h, text, signals))
          )
        ),
      o.current && BroughtIntoView(h, { key: "here" })
    ),
  (o.notes.length > 0 || o.actions.length > 0) &&
    Stack(h, { gap: 3 })
      .class("c-passage-under")
      .key(`under-${o.unit.ref}`)
      .children(
        o.actions.length > 0 &&
          Row(h, { gap: 2, wrap: true }).children(
            o.actions.map((action) => Pressable(h, { size: "small", ...action }).key(action.label))
          ),
        o.notes.map((note) => PassageNote(h, note))
      )
]

export const Passage = <M>(h: Html.H<M>, o: PassageOptions<M>) =>
  h.div
    .class("c-passage")
    .key(o.key)
    .attrs({
      role: "group",
      "aria-label": `Passage from ${o.source}`,
      "data-extent": o.extent ?? "excerpt",
      "data-picking": isPicking(o) ? "" : undefined
    })
    .children(passageLines(o).flatMap((each) => line(h, each)))
