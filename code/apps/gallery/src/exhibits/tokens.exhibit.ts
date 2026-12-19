import {
  box,
  grid,
  Heading,
  type Link,
  Mark,
  Node,
  Row,
  row,
  type Signal,
  signalMeaning,
  Span,
  Stack,
  stack,
  type State,
  Text
} from "@tutor/design-system"
import { motion, radius, space, type Theme, themes, type } from "@tutor/design-system/tokens"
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
        row(h.div, { gap: 3 }).key(key).children(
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
    { id: "contrast", label: "Contrast audit", description: "All 52 WCAG token contrast pairs expanded." }
  ],
  surfaces: ["web-desktop", "web-phone"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const checks = allContrastChecks()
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
            h.div.class("g-signal-row").key(key).children(
              Row(h, { gap: 2 }).children(
                h.span.class("g-dot").style({ background: `var(--sig-${key}-line)` }),
                Span(h, { role: "label" }).children(key)
              ),
              Span(h, { role: "small", tone: "quiet" }).children(`${signalMeaning[key]}. ${form}.`),
              Span(h, { role: "reading" }).children("the ", Mark(h, asSignal(key)).children("first premise")),
              Node(h, { signal: asSignal(key) }).children("A premise")
            )
          )
        )
      ),
      h.details.class("g-details").attr("open", ctx.state === "contrast" ? "" : undefined).children(
        h.summary.children(Span(h, { role: "label" }).children(`Contrast audit: ${passing} of ${checks.length} pairs pass`)),
        h.ul.class("g-contrast-grid").children(
          checks.map((item) =>
            row(h.li, { gap: 3 }).key(`${item.theme}:${item.label}`).children(
              h.span.class("g-contrast-chip").style({ color: item.fg, background: item.bg }).children("Aa"),
              Stack(h, { gap: 0 }).class("p-grow").children(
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

const typeSamples: Record<keyof typeof type, string> = {
  title: "What is virtue?",
  heading: "Meno's paradox",
  subheading: "Recollection",
  reading: "And how will you inquire, Socrates, into that which you do not know? What will you put forth as the subject of inquiry?",
  body: "Three skills are due today. Each review takes about five minutes.",
  label: "Review Meno's paradox",
  small: "Level 3 of 5, due on Friday",
  code: 'const due = yield* learner.due("today")'
}

export const tokensTypeExhibit = defineExhibit({
  id: "tokens-type",
  title: "Type scale",
  group: "Tokens",
  kind: "token",
  summary: "Source Serif 4 for reading, Atkinson Hyperlegible Next for UI, and Atkinson Hyperlegible Mono for code.",
  variants: [
    {
      key: "tone",
      label: "Tone",
      defaultValue: "default",
      options: [
        { value: "default", label: "Default" },
        { value: "quiet", label: "Quiet" },
        { value: "muted", label: "Muted" }
      ]
    }
  ],
  states: [{ id: "scale", label: "All roles", description: "All eight type roles with line height and face." }],
  surfaces: ["web-desktop", "web-phone"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const toneVal = variantValue(ctx.variants, "tone", "default")
    const tone = toneVal === "quiet" || toneVal === "muted" ? toneVal : "default"
    return Stack(h, { gap: 0 }).children(
      (Object.keys(type) as Array<keyof typeof type>).map((role) => {
        const [size, lh, weight, face] = type[role]
        return h.div.class("g-type-row").key(role).children(
          Stack(h, { gap: 1 }).children(
            Span(h, { role: "label" }).children(role),
            Span(h, { role: "small", tone: "muted" }).children(
              `${size} px on a ${Math.round(size * lh)} px line, weight ${weight}, ${face} face`
            )
          ),
          Text(h, { role, tone }).children(typeSamples[role])
        )
      })
    )
  }
})

export const tokensScaleExhibit = defineExhibit({
  id: "tokens-scale",
  title: "Space, radius, and motion",
  group: "Tokens",
  kind: "token",
  summary: "4 px spacing steps, cut radii, and overshoot-free motion that drops to zero under reduced motion.",
  variants: [],
  states: [{ id: "all", label: "All scales", description: "Spacing steps, radii, and motion durations." }],
  surfaces: ["web-desktop", "web-phone"],
  defaultViewport: "desktop",
  renderWeb: (h) =>
    grid(h.div, { gap: 6, min: 280 }).children(
      Stack(h, { gap: 2 }).children(
        Span(h, { role: "label" }).children("Space"),
        ...(Object.entries(space) as Array<[string, number]>)
          .filter(([, value]) => value > 0)
          .map(([key, value]) =>
            row(h.div, { gap: 3 }).key(key).children(
              Span(h, { role: "small", tone: "muted", numeric: true }).class("g-scale-key").children(key),
              h.span.class("g-space-bar").style({ width: `${value}px` }),
              Span(h, { role: "small", tone: "muted", numeric: true }).children(`${value} px`)
            )
          )
      ),
      Stack(h, { gap: 6 }).children(
        Stack(h, { gap: 3 }).children(
          Span(h, { role: "label" }).children("Radius"),
          Row(h, { gap: 4, wrap: true }).children(
            (Object.entries(radius) as Array<[string, number]>).map(([key, value]) =>
              Stack(h, { gap: 1, align: "center" }).key(key).children(
                h.span.class("g-radius-box").style({ borderRadius: `${value}px` }),
                Span(h, { role: "small" }).children(key),
                Span(h, { role: "small", tone: "muted", numeric: true }).children(`${value} px`)
              )
            )
          )
        ),
        Stack(h, { gap: 3 }).class("g-motion-group").children(
          Span(h, { role: "label" }).children("Motion (hover to play)"),
          ...(Object.entries(motion.duration) as Array<[string, number]>).map(([key, value]) =>
            row(h.div, { gap: 3 }).key(key).children(
              Span(h, { role: "small", tone: "muted" }).class("g-scale-key").children(key),
              h.span.class("g-motion-track").children(
                h.span.class("g-motion-dot").style({ transitionDuration: `${value}ms` })
              ),
              Span(h, { role: "small", tone: "muted", numeric: true }).children(`${value} ms`)
            )
          )
        )
      )
    )
})
