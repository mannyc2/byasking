import type { Html } from "effect/ui/html"
import { emblemOf, type EmblemOptions, type EmblemShape, figures } from "./emblem.logic.ts"

/** An outline is drawn inside its box, as a border is. */
const Shape = <M>(h: Html.H<M>, { at: [x, y, width, height], kind, line, tone, turn }: EmblemShape) => {
  const inset = (line ?? 0) / 2
  const [w, t] = [width - inset * 2, height - inset * 2]
  const drawn =
    kind === "disc"
      ? h.ellipse.attrs({
          cx: String(x + width / 2),
          cy: String(y + height / 2),
          rx: String(w / 2),
          ry: String(t / 2)
        })
      : h.rect.attrs({ x: String(x + inset), y: String(y + inset), width: String(w), height: String(t) })
  return drawn.attrs({
    "data-tone": tone,
    "data-line": line === undefined ? undefined : "",
    "stroke-width": line === undefined ? undefined : String(line),
    transform: turn === undefined ? undefined : `rotate(${turn} ${x + width / 2} ${y + height / 2})`
  })
}

/** A course's cover. The title is always beside it, so screen readers skip it. */
export const Emblem = <M>(h: Html.H<M>, { size = "regular", title }: EmblemOptions) => {
  const { figure, pigment } = emblemOf(title)
  return h.span
    .class("c-emblem")
    .attrs({ "data-size": size, "data-pigment": pigment, "aria-hidden": "true" })
    .children(
      h.svg
        .attr("viewBox", "0 0 100 100")
        .children(figures[figure].map((shape, i) => Shape(h, shape).key(`shape-${i}`)))
    )
}
