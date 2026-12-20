/** The three things the first screen's stage shows: the Meno's diagonal, a code walk, and an argument to read. */
import { Code, CodeLine, Join, Mark, Node, Pressable, Row, Stack, Text, Token } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  CONCLUSION,
  GEOMETRY_CAPTION,
  GEOMETRY_SIGNALS,
  type GeometryPart,
  geometryWords,
  MORPH_LINES,
  MORPH_STEPS,
  type MorphStep,
  morphStep,
  type Premise,
  PREMISES,
  readingOf
} from "./heroStage.logic.ts"

/** One small square of the drawing, and where the 4 by 4 grid starts. */
const U = 40
const X0 = 30
const Y0 = 18
const px = (x: number, y: number) => `${X0 + x * U},${Y0 + y * U}`
/** Where a grid unit falls, as an attribute: across and down. */
const gx = (x: number) => String(X0 + x * U)
const gy = (y: number) => String(Y0 + y * U)

export interface GeometryOptions<M> {
  /** The part lit by a press or a pointer over its words. */
  readonly lit: GeometryPart | null
  readonly onPress: (part: GeometryPart) => M
  readonly onHover: (part: GeometryPart | null) => M
}

/** The drawing: a grid of 4 by 4, the first square in its corner, its diagonal, and the square on that diagonal. */
const drawing = <M>(h: Html.H<M>, o: GeometryOptions<M>) =>
  h.svg
    .class("l-geo")
    .attrs({ viewBox: "0 0 220 200", role: "img", "aria-label": geometryWords(o.lit), "data-lit": o.lit ?? "none" })
    .children(
      h.g
        .class("l-geo-grid")
        .children(
          [0, 1, 2, 3, 4].flatMap((n) => [
            h.line.key(`x${n}`).attrs({ x1: gx(n), y1: gy(0), x2: gx(n), y2: gy(4) }),
            h.line.key(`y${n}`).attrs({ x1: gx(0), y1: gy(n), x2: gx(4), y2: gy(n) })
          ])
        ),
      h.rect.class("l-geo-first").attrs({ x: gx(0), y: gy(0), width: String(2 * U), height: String(2 * U) }),
      h.svgText
        .class("l-geo-label")
        .attrs({ x: String(X0 - 10), y: String(Y0 + U + 5), "text-anchor": "end" })
        .children("2"),
      h.g
        .class("l-geo-part")
        .attrs({ "data-part": "tilted", "data-signal": "link2" })
        .on("click", () => o.onPress("tilted"))
        .children(
          h.polygon.class("l-geo-tilt").attrs({ points: [px(2, 0), px(4, 2), px(2, 4), px(0, 2)].join(" ") }),
          h.svgText
            .class("l-geo-area")
            .attrs({ x: gx(2), y: String(Y0 + 2 * U + 6), "text-anchor": "middle" })
            .children("8")
        ),
      h.g
        .class("l-geo-part")
        .attrs({ "data-part": "diagonal", "data-signal": "link1" })
        .on("click", () => o.onPress("diagonal"))
        .children(
          h.line.class("l-geo-diag").attrs({ x1: gx(0), y1: gy(2), x2: gx(2), y2: gy(0), pathLength: "1" }),
          h.circle.class("l-geo-end").attrs({ cx: gx(0), cy: gy(2), r: "4" }),
          h.circle.class("l-geo-end").attrs({ cx: gx(2), cy: gy(0), r: "4" })
        )
    )

/** The Meno's diagonal: its words and its drawing light each other. */
export const GeometryMode = <M>(h: Html.H<M>, o: GeometryOptions<M>) =>
  Stack(h, { gap: 4 })
    .class("l-mode")
    .children(
      h.div.class("l-geo-frame").children(drawing(h, o)),
      h.p.class("l-hero-caption").children(
        GEOMETRY_CAPTION.map((run, i) =>
          typeof run === "string"
            ? run
            : Mark(h, GEOMETRY_SIGNALS[run.part], o.onPress(run.part))
                .key(`${i}`)
                .attr("aria-pressed", o.lit === run.part ? "true" : "false")
                .on("pointerenter", ({ pointerType }) => (pointerType === "mouse" ? o.onHover(run.part) : undefined))
                .on("pointerleave", ({ pointerType }) => (pointerType === "mouse" ? o.onHover(null) : undefined))
                .children(run.text)
        )
      )
    )

export interface MorphOptions<M> {
  readonly step: MorphStep
  readonly onStep: (step: MorphStep) => M
}

/** A walk through code a step at a time: the lines a step is about stand out, the rest step back. */
export const MorphMode = <M>(h: Html.H<M>, o: MorphOptions<M>) => {
  const { caption, lines } = morphStep(o.step)
  return Stack(h, { gap: 4 })
    .class("l-mode")
    .children(
      Code(h, "Doubling a square, in code").children(
        MORPH_LINES.map(({ tokens }, i) =>
          CodeLine(h, { number: i + 1, signal: lines.get(i + 1), dimmed: !lines.has(i + 1) })
            .key(`${i}`)
            .children(tokens.map(([kind, text], t) => Token(h, kind, text).key(`${t}`)))
        )
      ),
      h.p
        .class("l-hero-caption")
        .children(
          caption.map((run, i) => (typeof run === "string" ? run : Mark(h, run.signal).key(`${i}`).children(run.text)))
        ),
      Row(h, { gap: 2, wrap: true })
        .class("l-steps-row")
        .attrs({ role: "group", "aria-label": "Steps of the walk" })
        .children(
          MORPH_STEPS.map((step) =>
            Pressable(h, {
              label: `Step ${step}`,
              size: "small",
              emphasis: "plain",
              pressed: o.step === step,
              onPress: o.onStep(step)
            }).key(`step-${step}`)
          )
        )
    )
}

export interface ArgumentOptions<M> {
  readonly premise: Premise | null
  readonly onPress: (premise: Premise) => M
}

/** Two premises and what they're said to show. A premise pressed is the learner's pick, and the tutor asks about it. */
export const ArgumentMode = <M>(h: Html.H<M>, o: ArgumentOptions<M>) =>
  Stack(h, { gap: 4 })
    .class("l-mode")
    .children(
      Stack(h, { gap: 0 })
        .class("l-arg")
        .children(
          h.div.class("l-arg-premises").children(
            PREMISES.map(({ id, label }) =>
              Node(h, {
                label,
                selected: o.premise === id,
                signal: o.premise === id ? { state: "attention" } : undefined,
                dimmed: o.premise !== null && o.premise !== id,
                onPress: o.onPress(id)
              }).key(id)
            )
          ),
          Join(h, 2),
          h.div.class("l-arg-conclusion").children(Node(h, { label: CONCLUSION, reading: true }))
        ),
      Text(h, { role: "reading" })
        .class("l-hero-caption")
        .attrs({ "aria-live": "polite", "data-asked": o.premise === null ? undefined : "" })
        .children(readingOf(o.premise))
    )
