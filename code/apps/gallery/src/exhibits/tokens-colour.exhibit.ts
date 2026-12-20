import { type Link, type Signal, signalMeaning, type State } from "@tutor/design-system/options"
import { box, Disclosure, grid, Heading, Mark, Node, Row, row, Span, Stack, stack } from "@tutor/design-system/web"
import { type Theme, themes } from "@tutor/design-system/tokens"
import type { Html } from "effect/ui/html"
import { allContrastChecks } from "../core/contrast.ts"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const neutralRoles = [
  ["ground", "Ground"],
  ["surface", "Surface"],
  ["sunken", "Sunken"],
  ["line", "Line"],
  ["lineStrong", "Line, strong"],
  ["text", "Text"],
  ["textQuiet", "Text, quiet"],
  ["textMuted", "Text, muted"],
  ["textWaiting", "Text, waiting"],
  ["action", "Action"],
  ["danger", "Danger"],
  ["inverse", "Inverse"],
  ["focus", "Focus"]
] as const

const signalForms: ReadonlyArray<readonly [Link | State, string]> = [
  ["link1", "Underline in text, outline on the stage"],
  ["link2", "Second linked idea in the same scene"],
  ["link3", "Third, and the most a scene may use"],
  ["agree", "Solid ring with check glyph, double underline in text"],
  ["conflict", "Struck through"],
  ["attention", "Highlighter fill"],
  ["own", "Dashed, in ink"]
]

const checks = allContrastChecks()

const asSignal = (k: Link | State): Signal =>
  k === "link1" || k === "link2" || k === "link3" ? { link: k } : { state: k }

const renderNeutrals = <M>(h: Html.H<M>, theme: Theme) =>
  box(stack(h.div.attr("data-theme", theme.name), { gap: 4 }), {
    pad: 5,
    surface: "ground",
    line: true,
    radius: 3
  }).children(
    Span(h, { role: "label" }).children(theme.name === "light" ? "Light, the default" : "Dark, on request"),
    grid(h.div, { gap: 3, min: 160 }).children(
      neutralRoles.map(([key, label]) =>
        row(h.div, { gap: 3 })
          .key(key)
          .children(
            h.span.class("g-swatch").style({ background: theme.neutral[key] }),
            Stack(h, { gap: 0 }).children(
              Span(h, { role: "small" }).children(label),
              Span(h, { role: "small", tone: "muted" }).class("g-mono-sm").children(theme.neutral[key])
            )
          )
      )
    )
  )

export const tokensColourExhibit = defineExhibit({
  id: "tokens-colour",
  title: "Colour and contrast",
  group: "Tokens",
  kind: "token",
  summary: "Near-colourless slate ground and ink actions keep hue rare so every signal carries shape and contrast.",
  variants: [
    {
      key: "palette",
      label: "Neutral view",
      defaultValue: "both",
      options: [
        { value: "both", label: "Light and dark" },
        { value: "active", label: "Active theme" }
      ]
    }
  ],
  states: [
    { id: "overview", label: "Overview", description: "Neutrals, seven signals, and contrast summary." },
    { id: "contrast", label: "Contrast audit", description: `All ${checks.length} WCAG token contrast pairs expanded.` }
  ],
  surfaces: ["web-desktop", "web-phone"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const passing = checks.filter((c) => c.pass).length
    const paletteMode = variantValue(ctx.variants, "palette", "both")
    return Stack(h, { gap: 6 }).children(
      paletteMode === "both"
        ? grid(h.div, { gap: 4, min: 320 }).children(renderNeutrals(h, themes.light), renderNeutrals(h, themes.dark))
        : renderNeutrals(h, ctx.theme === "dark" ? themes.dark : themes.light),
      Stack(h, { gap: 2 }).children(
        Heading(h, 3).children("Signals"),
        Stack(h, { gap: 0 }).children(
          signalForms.map(([key, form]) =>
            h.div
              .class("g-signal-row")
              .key(key)
              .children(
                Row(h, { gap: 2 }).children(
                  h.span.class("g-dot").style({ background: `var(--sig-${key}-line)` }),
                  Span(h, { role: "label" }).children(key)
                ),
                Span(h, { role: "small", tone: "quiet" }).children(`${signalMeaning[key]}. ${form}.`),
                Span(h, { role: "reading" }).children("the ", Mark(h, asSignal(key)).children("first premise")),
                Node(h, { label: "A premise", signal: asSignal(key) })
              )
          )
        )
      ),
      Disclosure(
        h,
        {
          key: `contrast:${ctx.instance}`,
          label: `Contrast audit: ${passing} of ${checks.length} pairs pass`,
          open: ctx.state === "contrast",
          onToggle: (open) => ctx.onSync({ state: open ? "contrast" : "overview" })
        },
        h.ul.class("g-contrast-grid").children(
          checks.map((item) =>
            row(h.li, { gap: 3 })
              .key(`${item.theme}:${item.label}`)
              .children(
                h.span.class("g-contrast-chip").style({ color: item.fg, background: item.bg }).children("Aa"),
                Stack(h, { gap: 0 })
                  .class("p-grow")
                  .children(
                    Span(h, { role: "small" }).children(item.label),
                    Span(h, { role: "small", tone: "muted" }).children(item.theme)
                  ),
                Span(h, { role: "small", tone: "muted", numeric: true, nowrap: true }).children(
                  `${item.ratio.toFixed(1)} needs ${item.minimum}`
                )
              )
          )
        )
      )
    )
  }
})
