import * as Ios from "@tutor/design-system/native"
import { type Link, type Signal, signalMeaning, type State } from "@tutor/design-system/options"
import { Box, grid, Mark, Node, Row, Scene, SceneBody, Span, Stack, Text } from "@tutor/design-system/web"
import { axis, defineExhibit } from "../core/define.ts"

const allKinds = ["link1", "link2", "link3", "agree", "conflict", "attention", "own"] as const

const toSignal = (kind: Link | State): Signal =>
  kind === "link1" || kind === "link2" || kind === "link3" ? { link: kind } : { state: kind }

const tuiBadge: Record<Link | State, { readonly cls: string; readonly prefix: string }> = {
  link1: { cls: "g-tui-link1", prefix: "1" },
  link2: { cls: "g-tui-link2", prefix: "2" },
  link3: { cls: "g-tui-link3", prefix: "3" },
  agree: { cls: "g-tui-agree", prefix: "✓" },
  conflict: { cls: "g-tui-conflict", prefix: "×" },
  attention: { cls: "g-tui-attention", prefix: "!" },
  own: { cls: "g-tui-own", prefix: "~" }
}

export const signalExhibit = defineExhibit({
  id: "signals",
  title: "Signals, Mark, and Node",
  group: "Primitives",
  summary: "Every signal carries both a hue and a form so meaning survives colour blindness and greyscale.",
  code: [
    'Mark(h, { link: "link1" }).children("the first premise")',
    'Node(h, { label: "Premise accepted", signal: { state: "agree" } })'
  ],
  variants: [
    {
      key: "kind",
      label: "Signal",
      defaultValue: "link1",
      options: allKinds.map((k) => ({ value: k, label: k }))
    },
    axis("focusing", "Scene focus", { on: "Focusing (dims others)", off: "Full brightness" })
  ],
  states: {
    default: ["Signal only", "Node carries the chosen signal."],
    selected: ["Selected node", "2 px ink ring marks learner selection."]
  },
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const sig = toSignal(ctx.option("kind", allKinds))
    const focusing = ctx.variants["focusing"] === "on"
    const selected = ctx.state === "selected"
    return Stack(h, { gap: 4 }).children(
      Text(h, { role: "reading" }).children(
        "The tutor points at ",
        Mark(h, sig).children("the first premise"),
        " while the rest of the stage stays quiet."
      ),
      Scene(h, { label: "Signal stage", size: "compact" }).children(
        SceneBody(h).children(
          grid(h.div, { gap: 3, min: 160 }).children(
            Node(h, {
              label: "You either know what you seek or you do not.",
              signal: sig,
              selected,
              onPress: ctx.to(selected ? "default" : "selected")
            }),
            Node(h, { label: "If you know it, you need not inquire.", dimmed: focusing })
          )
        )
      )
    )
  },
  renderMatrix: (h, ctx) =>
    grid(h.div, { gap: 3, min: 240 }).children(
      allKinds.map((kind) => {
        const sig = toSignal(kind)
        return Box(h, { pad: 4, surface: "surface", line: true, radius: 2 })
          .key(kind)
          .children(
            Stack(h, { gap: 3 }).children(
              Row(h, { justify: "between" }).children(
                Span(h, { role: "label" }).children(kind),
                Span(h, { role: "small", tone: "muted" }).children(signalMeaning[kind])
              ),
              Text(h, { role: "reading" }).children("See ", Mark(h, sig).children("marked phrase")),
              Node(h, {
                label: "A premise on the stage",
                signal: sig,
                onPress: ctx.pick("kind", kind)
              })
            )
          )
      })
    ),
  renderTerminal: (h, ctx) => {
    const meta = tuiBadge[ctx.option("kind", allKinds)]
    return h.div
      .class("g-tui-body")
      .children(
        h.div
          .class("g-tui-line")
          .children("The tutor points at ", h.span.class(meta.cls).children("the first premise"), "."),
        h.div.class("g-tui-line g-tui-muted").children("────────────────────────────────────────"),
        h.div
          .class(`g-tui-line ${meta.cls}`)
          .children(
            ctx.state === "selected"
              ? `[${meta.prefix}] [You either know what you seek or you do not.]`
              : `[${meta.prefix}] You either know what you seek or you do not.`
          ),
        h.div.class("g-tui-line g-tui-muted").children("    If you know it, you need not inquire.")
      )
  },
  renderNative: (h, ctx) => {
    const signal = toSignal(ctx.option("kind", allKinds))
    const selected = ctx.state === "selected"
    return Ios.Stack(h, { gap: 4 }).children(
      Ios.Text(h, { role: "reading" }).children(
        "Pointing at ",
        Ios.Mark(h, signal).children("the first premise"),
        " while the rest of the stage stays quiet."
      ),
      Ios.Scene(h, { label: "Signal stage" }).children(
        Ios.SceneBody(h).children(
          Ios.Node(h, {
            label: "You either know what you seek or you do not.",
            signal,
            selected,
            onPress: ctx.to(selected ? "default" : "selected")
          }),
          Ios.Node(h, {
            label: "If you know it, you need not inquire.",
            dimmed: ctx.variants["focusing"] === "on"
          })
        )
      )
    )
  }
})
