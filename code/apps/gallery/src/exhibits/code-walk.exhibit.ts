import { Code, CodeLine, Pressable, Row, type Signal, Stack, Token, type TokenKind } from "@tutor/design-system"
import { defineExhibit } from "../core/exhibit.ts"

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

export const codeWalkExhibit = defineExhibit({
  id: "code-walk",
  title: "CodeWalk",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Monochrome syntax by default so link hues and conflict strikes stand out cleanly on highlighted code lines.",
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
        Pressable(h, { emphasis: "plain", size: "small", onPress: ctx.onSync({ state: nextState }) }).children(
          "Next highlight"
        )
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
        return h.div
          .class(`g-tui-line ${cls}`)
          .key(String(index))
          .children(`${index + 1}  ${textLine}`)
      })
    )
  },
  renderIos: (h, ctx) => {
    const signals = codeSignalsFor(ctx.state)
    return Stack(h, { gap: 3 })
      .class("g-ios-content")
      .children(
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
