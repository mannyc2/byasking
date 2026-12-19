import * as Ios from "@tutor/design-system/native"
import { type Link, type Signal, signalMeaning, type State } from "@tutor/design-system/options"
import { Box, grid, Mark, Node, Row, Scene, SceneBody, Span, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const allKinds: ReadonlyArray<Link | State> = ["link1", "link2", "link3", "agree", "conflict", "attention", "own"]

const toSignal = (kind: string): Signal =>
  kind === "link1" || kind === "link2" || kind === "link3"
    ? { link: kind }
    : kind === "agree" || kind === "conflict" || kind === "attention" || kind === "own"
      ? { state: kind }
      : { link: "link1" }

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
  kind: "primitive",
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
    {
      key: "focusing",
      label: "Scene focus",
      defaultValue: "on",
      options: [
        { value: "on", label: "Focusing (dims others)" },
        { value: "off", label: "Full brightness" }
      ]
    }
  ],
  states: [
    { id: "default", label: "Signal only", description: "Node carries the chosen signal." },
    { id: "selected", label: "Selected node", description: "2 px ink ring marks learner selection." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const kind = variantValue(ctx.variants, "kind", "link1")
    const sig = toSignal(kind)
    const focusing = variantValue(ctx.variants, "focusing", "on") === "on"
    const selected = ctx.state === "selected"
    return Stack(h, { gap: 4 }).children(
      Text(h, { role: "reading" }).children(
        "The tutor points at ",
        Mark(h, sig).children("the first premise"),
        " while the rest of the stage stays quiet."
      ),
      Scene(h, { label: "Signal stage" })
        .class("g-compact-scene")
        .children(
          SceneBody(h).children(
            grid(h.div, { gap: 3, min: 160 }).children(
              Node(h, {
                label: "You either know what you seek or you do not.",
                signal: sig,
                selected,
                onPress: ctx.onSync({ state: selected ? "default" : "selected" })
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
                onPress: ctx.onSync({ variants: { ...ctx.variants, kind } })
              })
            )
          )
      })
    ),
  renderTerminal: (h, ctx) => {
    const kind = variantValue(ctx.variants, "kind", "link1") as Link | State
    const meta = tuiBadge[kind] ?? tuiBadge.link1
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
    const signal = toSignal(variantValue(ctx.variants, "kind", "link1"))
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
            onPress: ctx.onSync({ state: selected ? "default" : "selected" })
          }),
          Ios.Node(h, {
            label: "If you know it, you need not inquire.",
            dimmed: variantValue(ctx.variants, "focusing", "on") === "on"
          })
        )
      )
    )
  }
})
