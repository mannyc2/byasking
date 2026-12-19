import * as Ios from "@tutor/design-system/native"
import { type Signal, wordState } from "@tutor/design-system/options"
import { grid, Join, Node, Point, Scene, SceneBody, Span, Stack, Text, Track, Word } from "@tutor/design-system/web"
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
        Point(h, { axis }).children(
          Span(h, { role: "small", tone: "muted" }).children("70a"),
          Span(h, { role: "small" }).children("Can virtue be taught?")
        ),
        Point(h, { axis, signal: { link: "link1" } }).children(
          Span(h, { role: "small", tone: "muted" }).children("80d"),
          Span(h, { role: "small" }).children("The paradox")
        ),
        Point(h, { axis }).children(
          Span(h, { role: "small", tone: "muted" }).children("82b"),
          Span(h, { role: "small" }).children("The slave boy")
        )
      ),
      Scene(h, { label: "Join example" })
        .class("g-compact-scene")
        .children(
          SceneBody(h).children(
            grid(h.div, { gap: 3, cols: 3 }).children(
              Node(h, { label: "Premise one", signal: { link: "link1" } }),
              Node(h, { label: "Premise two", dimmed: true }),
              Node(h, { label: "Premise three", signal: { state: "agree" } })
            ),
            Join(h, 3),
            Node(h, { label: "Conclusion", dimmed: true })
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
  renderNative: (h, ctx) => {
    const axis = variantValue(ctx.variants, "axis", "horizontal") === "vertical" ? "vertical" : "horizontal"
    const words = "Then if half knowing is possible, the first premise is false.".split(" ")
    const revealed = ctx.state === "early" ? 3 : ctx.state === "mid" ? 6 : words.length
    const point = (place: string, title: string, signal?: Signal) =>
      Ios.Point(h, { axis, signal }).children(
        Ios.Text(h, { role: "small", tone: "muted" }).children(place),
        Ios.Text(h, { role: "small" }).children(title)
      )
    return Ios.Stack(h, { gap: 6 }).children(
      Ios.Track(h, { axis, label: "The dialogue in order" }).children(
        point("70a", "Can virtue be taught?"),
        point("80d", "The paradox", { link: "link1" }),
        point("82b", "The slave boy")
      ),
      Ios.Scene(h, { label: "Join example" }).children(
        Ios.SceneBody(h).children(
          Ios.Grid(h, { gap: 2, cols: 2 }, [
            Ios.Node(h, { label: "Premise one", signal: { link: "link1" } }),
            Ios.Node(h, { label: "Premise two", signal: { state: "agree" } })
          ]),
          Ios.Join(h, 2),
          Ios.Node(h, { label: "Conclusion", dimmed: true })
        )
      ),
      Ios.Text(h, { role: "reading" }).children(
        words.flatMap((w, i) => [Ios.Word(h, wordState(i, revealed)).key(`${i}-${w}`).children(w), " "])
      )
    )
  }
})
