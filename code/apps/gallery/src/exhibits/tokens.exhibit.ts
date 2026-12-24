import { Struct } from "effect"
import { grid, Row, row, Span, Stack, Text } from "@tutor/design-system/web"
import { motion, radius, space, type } from "@tutor/design-system/tokens"
import { axis, defineExhibit } from "../core/define.ts"

const typeSamples: Record<keyof typeof type, string> = {
  display: "Meno",
  title: "What is virtue?",
  heading: "Meno's paradox",
  subheading: "Recollection",
  reading:
    "And how will you inquire, Socrates, into that which you do not know? What will you put forth as the subject of inquiry?",
  body: "Three skills are due today. Each review takes about five minutes.",
  label: "Review Meno's paradox",
  small: "Level 3 of 5, due on Friday",
  code: 'const due = yield* learner.due("today")'
}

export const tokensTypeExhibit = defineExhibit({
  id: "tokens-type",
  title: "Type scale",
  group: "Tokens",
  summary: "Source Serif 4 for reading, Atkinson Hyperlegible Next for UI, and Atkinson Hyperlegible Mono for code.",
  variants: [axis("tone", "Tone", { default: "Default", quiet: "Quiet", muted: "Muted" })],
  states: {
    scale: ["All roles", "All nine type roles with line height and face."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const tone = ctx.option("tone", ["default", "quiet", "muted"])
    return Stack(h, { gap: 0 }).children(
      Struct.keys(type).map((role) => {
        const [size, lh, weight, face] = type[role]
        return h.div
          .class("g-type-row")
          .key(role)
          .children(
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
  summary: "4 px spacing steps, cut radii, and overshoot-free motion that drops to zero under reduced motion.",
  states: {
    all: ["All scales", "Spacing steps, radii, and motion durations."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h) =>
    grid(h.div, { gap: 6, min: 280 }).children(
      Stack(h, { gap: 2 }).children(
        Span(h, { role: "label" }).children("Space"),
        ...(Object.entries(space) as Array<[string, number]>)
          .filter(([, value]) => value > 0)
          .map(([key, value]) =>
            row(h.div, { gap: 3 })
              .key(key)
              .children(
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
              Stack(h, { gap: 1, align: "center" })
                .key(key)
                .children(
                  h.span.class("g-radius-box").style({ borderRadius: `${value}px` }),
                  Span(h, { role: "small" }).children(key),
                  Span(h, { role: "small", tone: "muted", numeric: true }).children(`${value} px`)
                )
            )
          )
        ),
        Stack(h, { gap: 3 })
          .class("g-motion-group")
          .children(
            Span(h, { role: "label" }).children("Motion (hover to play)"),
            ...(Object.entries(motion.duration) as Array<[string, number]>).map(([key, value]) =>
              row(h.div, { gap: 3 })
                .key(key)
                .children(
                  Span(h, { role: "small", tone: "muted" }).class("g-scale-key").children(key),
                  h.span
                    .class("g-motion-track")
                    .children(h.span.class("g-motion-dot").style({ transitionDuration: `var(--d-${key})` })),
                  Span(h, { role: "small", tone: "muted", numeric: true }).children(`${value} ms`)
                )
            )
          )
      )
    )
})
