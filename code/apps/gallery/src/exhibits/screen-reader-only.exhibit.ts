import { Row, ScreenReaderOnly, Span, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit } from "../core/exhibit.ts"

const rows = [
  { course: "Plato's Meno", due: 2 },
  { course: "Effect 4", due: 1 }
]

export const screenReaderOnlyExhibit = defineExhibit({
  id: "screen-reader-only",
  title: "ScreenReaderOnly",
  group: "Primitives",
  kind: "primitive",
  summary: "Words a screen reader needs where the layout alone tells everyone else. On iOS a label does this.",
  code: ['Span(h).children("2", ScreenReaderOnly(h).children(" reviews due in"))'],
  variants: [],
  states: [
    { id: "seen", label: "As seen", description: "A number beside a course. Its column says the rest." },
    { id: "heard", label: "As heard", description: "The same row with the hidden words drawn in." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 2 }).children(
      Span(h, { role: "small", tone: "muted" }).children("Reviews due"),
      rows.map(({ course, due }) => {
        const hidden = due === 1 ? " review due in " : " reviews due in "
        return Row(h, { gap: 2 })
          .key(course)
          .children(
            Span(h, { role: "label", numeric: true }).children(
              String(due),
              ctx.state === "heard"
                ? Span(h, { role: "small", tone: "muted" }).children(hidden)
                : ScreenReaderOnly(h).children(hidden)
            ),
            Text(h).children(course)
          )
      })
    )
})
