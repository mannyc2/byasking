import {
  Code,
  CodeLine,
  grid,
  Join,
  Node,
  Point,
  Pressable,
  Row,
  Scene,
  SceneBody,
  type Signal,
  Span,
  Stack,
  Text,
  Token,
  type TokenKind,
  Track,
  Word,
  wordState
} from "@tutor/design-system"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const codeLines: ReadonlyArray<ReadonlyArray<readonly [TokenKind, string]>> = [
  [
    ["keyword", "const"],
    ["plain", " "],
    ["name", "program"],
    ["plain", " = Effect.gen("],
    ["keyword", "function*"],
    ["plain", " () {"]
  ],
  [
    ["plain", "  "],
    ["keyword", "const"],
    ["plain", " learner = "],
    ["keyword", "yield*"],
    ["plain", " Learner"]
  ],
  [
    ["plain", "  "],
    ["keyword", "const"],
    ["plain", " due = "],
    ["keyword", "yield*"],
    ["plain", " learner.due("],
    ["string", '"today"'],
    ["plain", ")"]
  ],
  [
    ["plain", "  "],
    ["keyword", "return"],
    ["plain", " due.length  "],
    ["comment", "// a number, not an Effect"]
  ],
  [["plain", "})"]]
]

const codeSignalsFor = (state: string): Readonly<Record<number, Signal>> =>
  state === "line-2"
    ? { 1: { link: "link1" } }
    : state === "pair"
    ? { 1: { link: "link1" }, 2: { link: "link2" } }
    : state === "conflict"
    ? { 3: { state: "conflict" } }
    : {}

export const stagePrimitivesExhibit = defineExhibit({
  id: "stage-primitives",
  title: "Track, Join, and Word clock",
  group: "Primitives",
  kind: "primitive",
  summary: "Timeline tracks, argument brackets, and the timed word reveal clock that synchronises captions with the stage.",
  code: [
    'Track(h, { axis: "horizontal", label: "Meno in order" })',
    'words.map((w, i) => Word(h, wordState(i, revealed)).children(w))'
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
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("70a"), Span(h, { role: "small" }).children("Can virtue be taught?")),
        Point(h, { link: "link1" }).children(
          Span(h, { role: "small", tone: "muted" }).children("80d"),
          Span(h, { role: "small" }).children("The paradox")
        ),
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("82b"), Span(h, { role: "small" }).children("The slave boy"))
      ),
      Scene(h, { label: "Join example", focusing: true }).class("g-compact-scene").children(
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
    return h.div.class("g-tui-body").children(
      h.div.class("g-tui-line").children("○ 70a   Can virtue be taught?"),
      h.div.class("g-tui-line g-tui-link1").children("● 80d   The paradox"),
      h.div.class("g-tui-line").children("○ 82b   The slave boy"),
      h.div.class("g-tui-line g-tui-muted").children("────────────────────────────────────────"),
      h.div.class("g-tui-line").children(
        words.slice(0, revealed).join(" "),
        revealed < words.length && h.span.class("g-tui-muted").children(` ${words.slice(revealed).join(" ")}`)
      )
    )
  },
  renderIos: (h, ctx) => {
    const words = "Then if half knowing is possible, the first premise is false.".split(" ")
    const revealed = ctx.state === "early" ? 3 : ctx.state === "mid" ? 6 : words.length
    return Stack(h, { gap: 4 }).class("g-ios-content").children(
      Track(h, { axis: "vertical", label: "Dialogue timeline" }).children(
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("70a"), Span(h, { role: "small" }).children("Can virtue be taught?")),
        Point(h, { link: "link1" }).children(Span(h, { role: "small", tone: "muted" }).children("80d"), Span(h, { role: "small" }).children("The paradox")),
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("82b"), Span(h, { role: "small" }).children("The slave boy"))
      ),
      Text(h, { role: "reading" }).children(
        words.flatMap((w, i) => [Word(h, wordState(i, revealed)).key(`${i}-${w}`).children(w), " "])
      )
    )
  }
})

export const codeWalkExhibit = defineExhibit({
  id: "code-walk",
  title: "CodeWalk",
  group: "Primitives",
  kind: "primitive",
  summary: "Monochrome syntax by default so link hues and conflict strikes stand out cleanly on highlighted code lines.",
  code: ['Code(h, "Counting what is due").children(lines.map((l, i) => CodeLine(h, signals[i])...))'],
  variants: [],
  states: [
    { id: "none", label: "Unfocused", description: "All lines at full contrast with monochrome syntax." },
    { id: "line-2", label: "First link", description: "Line two highlighted with link1 while other lines dim." },
    { id: "pair", label: "Two links", description: "Lines two and three tied to link1 and link2." },
    { id: "conflict", label: "Conflict line", description: "Line four struck through with conflict state." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const signals = codeSignalsFor(ctx.state)
    const nextState =
      ctx.state === "none" ? "line-2" : ctx.state === "line-2" ? "pair" : ctx.state === "pair" ? "conflict" : "none"
    return Stack(h, { gap: 3 }).children(
      Code(h, "Counting what is due")
        .attr("data-focusing", Object.keys(signals).length > 0 ? "" : undefined)
        .children(
          codeLines.map((tokens, index) =>
            CodeLine(h, signals[index])
              .key(String(index))
              .children(tokens.map(([kind, value], j) => Token(h, kind, value).key(`${index}-${j}`)))
          )
        ),
      Row(h, { gap: 3 }).children(
        Pressable(h, { emphasis: "plain", size: "small", onPress: ctx.onSync({ state: nextState }) }).children("Next highlight")
      )
    )
  },
  renderTerminal: (h, ctx) => {
    const signals = codeSignalsFor(ctx.state)
    return h.div.class("g-tui-body").children(
      codeLines.map((tokens, index) => {
        const sig = signals[index]
        const textLine = tokens.map(([, v]) => v).join("")
        const cls =
          sig?.link === "link1"
            ? "g-tui-link1"
            : sig?.link === "link2"
            ? "g-tui-link2"
            : sig?.state === "conflict"
            ? "g-tui-conflict"
            : Object.keys(signals).length > 0
            ? "g-tui-muted"
            : ""
        return h.div.class(`g-tui-line ${cls}`).key(String(index)).children(`${index + 1}  ${textLine}`)
      })
    )
  },
  renderIos: (h, ctx) => {
    const signals = codeSignalsFor(ctx.state)
    return Stack(h, { gap: 3 }).class("g-ios-content").children(
      Code(h, "Counting what is due")
        .attr("data-focusing", Object.keys(signals).length > 0 ? "" : undefined)
        .children(
          codeLines.map((tokens, index) =>
            CodeLine(h, signals[index])
              .key(String(index))
              .children(tokens.map(([kind, value], j) => Token(h, kind, value).key(`${index}-${j}`)))
          )
        )
    )
  }
})
