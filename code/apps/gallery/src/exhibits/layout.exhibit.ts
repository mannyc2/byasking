import * as Ios from "@tutor/design-system/native"
import { Box, box, Divider, Grid, grid, grow, Row, Span, Spacer, Stack, Text } from "@tutor/design-system/web"
import type { Radius, Space } from "@tutor/design-system/tokens"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const toSpace = (v: string): Space => (v === "2" ? 2 : v === "6" ? 6 : 4)
const toRadius = (v: string): Radius => (v === "0" ? 0 : v === "1" ? 1 : v === "2" ? 2 : 3)

const toSurface = (v: string) => (v === "ground" || v === "sunken" ? v : "surface")

export const layoutExhibit = defineExhibit({
  id: "layout",
  title: "Layout primitives",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Composable decorators for stack, row, auto-collapsing grid, single-layer box, hairline dividers, and what takes the free space.",
  code: [
    "stack(h.section, { gap: 4 }).children(...)",
    "grid(h.div, { gap: 4, min: 200 }).children(...)",
    'box(h.aside, { pad: 5, surface: "surface", line: true, radius: 3 })',
    "Row(h).children(title, Spacer(h), close)",
    "Row(h).children(grow(h.div).children(answer), send)"
  ],
  variants: [
    {
      key: "gap",
      label: "Gap",
      defaultValue: "4",
      options: [
        { value: "2", label: "8 px (2)" },
        { value: "4", label: "16 px (4)" },
        { value: "6", label: "24 px (6)" }
      ]
    },
    {
      key: "surface",
      label: "Box surface",
      defaultValue: "surface",
      options: [
        { value: "ground", label: "Ground" },
        { value: "surface", label: "Surface" },
        { value: "sunken", label: "Sunken" }
      ]
    },
    {
      key: "radius",
      label: "Radius",
      defaultValue: "3",
      options: [
        { value: "0", label: "0 px" },
        { value: "1", label: "3 px" },
        { value: "2", label: "6 px" },
        { value: "3", label: "10 px" }
      ]
    }
  ],
  states: [
    { id: "responsive", label: "Responsive grid", description: "Grid collapses cleanly to a single column on phones." },
    { id: "fixed", label: "Three columns", description: "Fixed three-column grid with box container and divider." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const gap = toSpace(variantValue(ctx.variants, "gap", "4"))
    const surface = toSurface(variantValue(ctx.variants, "surface", "surface"))
    const rad = toRadius(variantValue(ctx.variants, "radius", "3"))
    const items = ["Premise one", "Premise two", "Premise three", "Conclusion"]
    return Stack(h, { gap }).children(
      Box(h, { pad: 4, surface, line: true, radius: rad }).children(
        Stack(h, { gap: 2 }).children(
          Span(h, { role: "label" }).children("Box container"),
          Text(h, { role: "small", tone: "quiet" }).children(
            "One container layer with padding, optional surface, and hairline border."
          )
        )
      ),
      Divider(h, { space: 1 }),
      ctx.state === "fixed"
        ? Grid(
            h,
            { gap, cols: 3 },
            items.slice(0, 3).map((item) =>
              box(h.div, { pad: 3, surface: "sunken", radius: rad })
                .key(item)
                .children(Span(h, { role: "small" }).children(item))
            )
          )
        : Grid(
            h,
            { gap, min: 160 },
            items.map((item) =>
              box(h.div, { pad: 3, surface: "sunken", radius: rad })
                .key(item)
                .children(Span(h, { role: "small" }).children(item))
            )
          ),
      Divider(h, { space: 1 }),
      Row(h, { gap: 2 }).children(
        Span(h, { role: "small" }).children("A spacer"),
        Spacer(h),
        Span(h, { role: "small" }).children("pushes these apart")
      ),
      Row(h, { gap: 2 }).children(
        box(grow(h.div), { pad: 3, surface: "sunken", radius: rad }).children(
          Span(h, { role: "small" }).children("This one grows")
        ),
        box(h.div, { pad: 3, surface: "sunken", radius: rad }).children(
          Span(h, { role: "small" }).children("This one doesn't")
        )
      )
    )
  },
  renderMatrix: (h) =>
    Stack(h, { gap: 5 }).children(
      Row(h, { gap: 3, wrap: true }).children(
        (["ground", "surface", "sunken"] as const).map((surface) =>
          Box(h, { pad: 4, surface, line: true, radius: 2 })
            .key(surface)
            .children(Span(h, { role: "small" }).children(`surface: ${surface}`))
        )
      ),
      Stack(h, { gap: 3 }).children(
        ([2, 4, 6] as const).map((gap) =>
          Row(h, { gap })
            .key(String(gap))
            .children(
              ["one", "two", "three"].map((cell) =>
                box(h.div, { pad: 3, surface: "sunken", radius: 2 })
                  .key(cell)
                  .children(Span(h, { role: "small" }).children(`gap ${gap}`))
              )
            )
        )
      ),
      grid(h.div, { gap: 3, cols: 4 }).children(
        ([0, 1, 2, 3] as const).map((n) =>
          Box(h, { pad: 3, surface: "surface", line: true, radius: n })
            .key(String(n))
            .children(Span(h, { role: "small" }).children(`radius ${n}`))
        )
      )
    ),
  renderTerminal: (h, ctx) =>
    h.div
      .class("g-tui-body")
      .children(
        h.div.class("g-tui-line g-tui-bold").children("┌─ Box container ──────────────────────────┐"),
        h.div.class("g-tui-line").children("│ One container layer with cell padding.   │"),
        h.div.class("g-tui-line g-tui-muted").children("└──────────────────────────────────────────┘"),
        h.div.class("g-tui-line g-tui-muted").children("────────────────────────────────────────────"),
        h.div
          .class("g-tui-line")
          .children(ctx.state === "fixed" ? "[Premise one]   [Premise two]   [Premise three]" : "├─ Premise one"),
        ctx.state !== "fixed" && h.div.class("g-tui-line").children("├─ Premise two"),
        ctx.state !== "fixed" && h.div.class("g-tui-line").children("├─ Premise three"),
        ctx.state !== "fixed" && h.div.class("g-tui-line").children("└─ Conclusion")
      ),
  renderNative: (h, ctx) => {
    const gap = toSpace(variantValue(ctx.variants, "gap", "4"))
    const surface = toSurface(variantValue(ctx.variants, "surface", "surface"))
    const radius = toRadius(variantValue(ctx.variants, "radius", "3"))
    const cell = (item: string) =>
      Ios.Box(h, { pad: 3, surface: "sunken", radius }).children(Ios.Text(h, { role: "small" }).children(item))
    return Ios.Stack(h, { gap }).children(
      Ios.Box(h, { pad: 4, surface, line: true, radius }).children(
        Ios.Text(h, { role: "label" }).children("Box container"),
        Ios.Text(h, { role: "small", tone: "quiet" }).children("The same space scale, in points.")
      ),
      Ios.Divider(h, { space: 1 }),
      ctx.state === "fixed"
        ? Ios.Grid(h, { gap, cols: 3 }, ["One", "Two", "Three"].map(cell))
        : Ios.Grid(h, { gap, min: 160 }, ["Premise one", "Premise two", "Premise three", "Conclusion"].map(cell)),
      Ios.Divider(h, { space: 1 }),
      Ios.Row(h, { gap: 2 }).children(
        Ios.Text(h, { role: "small" }).children("A spacer"),
        Ios.Spacer(h),
        Ios.Text(h, { role: "small" }).children("pushes these apart")
      )
    )
  }
})
