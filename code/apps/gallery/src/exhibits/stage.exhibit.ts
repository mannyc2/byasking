import {
  grid,
  Join,
  Node,
  Point,
  Scene,
  SceneBody,
  Span,
  Stack,
  Text,
  Track,
  Word,
  wordState
} from "@tutor/design-system"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

export const stagePrimitivesExhibit = defineExhibit({
  id: "stage-primitives",
  title: "Track, Join, and Word clock",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Timeline tracks, argument brackets, and the timed word reveal clock that synchronises captions with the stage.",
  code: [
    'Track(h, { axis: "horizontal", label: "Meno in order" })',
    "words.map((w, i) => Word(h, wordState(i, revealed)).children(w))"
  ],
  variants: [
    {
      key: "axis",
      label: "Track axis",
      defaultValue: "horizontal",
      options: [
        { value: "horizontal", label: "Horizontal" },
        { value: "vertical", label: "Vertical" }
      ]
    }
  ],
  states: [
    { id: "early", label: "Early reveal", description: "First three words out on the text clock." },
    { id: "mid", label: "Mid reveal", description: "Six words revealed; remaining words wait quietly." },
    { id: "full", label: "Revealed", description: "Entire sentence revealed on the clock." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const axis = variantValue(ctx.variants, "axis", "horizontal") === "vertical" ? "vertical" : "horizontal"
    const words = "Then if half knowing is possible, the first premise is false.".split(" ")
    const revealed = ctx.state === "early" ? 3 : ctx.state === "mid" ? 6 : words.length
    return Stack(h, { gap: 5 }).children(
      Track(h, { axis, label: "The dialogue in order" }).children(
        Point(h).children(
          Span(h, { role: "small", tone: "muted" }).children("70a"),
          Span(h, { role: "small" }).children("Can virtue be taught?")
        ),
        Point(h, { link: "link1" }).children(
          Span(h, { role: "small", tone: "muted" }).children("80d"),
          Span(h, { role: "small" }).children("The paradox")
        ),
        Point(h).children(
          Span(h, { role: "small", tone: "muted" }).children("82b"),
          Span(h, { role: "small" }).children("The slave boy")
        )
      ),
      Scene(h, { label: "Join example", focusing: true })
        .class("g-compact-scene")
        .children(
          SceneBody(h).children(
            grid(h.div, { gap: 3, cols: 3 }).children(
              Node(h, { signal: { link: "link1" } }).children("Premise one"),
              Node(h).children("Premise two"),
              Node(h, { signal: { state: "agree" } }).children("Premise three")
            ),
            Join(h, 3),
            Node(h).children("Conclusion")
          )
        ),
      Text(h, { role: "reading" }).children(
        words.flatMap((w, i) => [Word(h, wordState(i, revealed)).key(`${i}-${w}`).children(w), " "])
      )
    )
  },
  renderTerminal: (h, ctx) => {
    const words = "Then if half knowing is possible, the first premise is false.".split(" ")
    const revealed = ctx.state === "early" ? 3 : ctx.state === "mid" ? 6 : words.length
    return h.div
      .class("g-tui-body")
      .children(
        h.div.class("g-tui-line").children("○ 70a   Can virtue be taught?"),
        h.div.class("g-tui-line g-tui-link1").children("● 80d   The paradox"),
        h.div.class("g-tui-line").children("○ 82b   The slave boy"),
        h.div.class("g-tui-line g-tui-muted").children("────────────────────────────────────────"),
        h.div
          .class("g-tui-line")
          .children(
            words.slice(0, revealed).join(" "),
            revealed < words.length && h.span.class("g-tui-muted").children(` ${words.slice(revealed).join(" ")}`)
          )
      )
  },
  renderIos: (h, ctx) => {
    const words = "Then if half knowing is possible, the first premise is false.".split(" ")
    const revealed = ctx.state === "early" ? 3 : ctx.state === "mid" ? 6 : words.length
    return Stack(h, { gap: 4 })
      .class("g-ios-content")
      .children(
        Track(h, { axis: "vertical", label: "Dialogue timeline" }).children(
          Point(h).children(
            Span(h, { role: "small", tone: "muted" }).children("70a"),
            Span(h, { role: "small" }).children("Can virtue be taught?")
          ),
          Point(h, { link: "link1" }).children(
            Span(h, { role: "small", tone: "muted" }).children("80d"),
            Span(h, { role: "small" }).children("The paradox")
          ),
          Point(h).children(
            Span(h, { role: "small", tone: "muted" }).children("82b"),
            Span(h, { role: "small" }).children("The slave boy")
          )
        ),
        Text(h, { role: "reading" }).children(
          words.flatMap((w, i) => [Word(h, wordState(i, revealed)).key(`${i}-${w}`).children(w), " "])
        )
      )
  }
})
