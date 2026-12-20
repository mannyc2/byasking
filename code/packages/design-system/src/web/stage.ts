/** The stage's parts on the web. */
import type { Html } from "effect/ui/html"
import { describeSignal } from "../options/signal.ts"
import type {
  CodeLineOptions,
  NodeOptions,
  PointOptions,
  SceneOptions,
  TokenKind,
  TrackOptions
} from "../options/stage.ts"
import { signal } from "./signal.ts"

/** The stage's frame. Light, like every reading surface. */
export const Scene = <M>(h: Html.H<M>, o: SceneOptions) =>
  h.section.class("p-scene").attr("aria-label", o.label).attr("data-size", o.size)

/** The scene's top line: where you are, the step, controls. */
export const SceneBar = <M>(h: Html.H<M>) => h.div.class("p-scene-bar")
/** The scene's content, centred in the space left. */
export const SceneBody = <M>(h: Html.H<M>) => h.div.class("p-scene-body")

/** A real button when given `onPress`. */
export const Node = <M>(h: Html.H<M>, o: NodeOptions<M>) => {
  const base = o.onPress === undefined ? h.div : h.button.attr("type", "button").on("click", o.onPress)
  return signal(base.class("p-node"), o.signal)
    .attr("data-role", o.reading === true ? "reading" : undefined)
    .attr("data-dimmed", o.dimmed === true ? "" : undefined)
    .attr("data-selected", o.selected === true ? "" : undefined)
    .attr(
      "aria-pressed",
      o.onPress === undefined || o.selected === undefined ? undefined : o.selected ? "true" : "false"
    )
    .attr("aria-description", describeSignal(o.signal))
    .children(o.label)
}

/** A bracket joining `count` equal columns above to one thing below. */
export const Join = <M>(h: Html.H<M>, count: number) =>
  h.div
    .class("p-join")
    .attr("aria-hidden", "true")
    .style({ "--count": String(Math.max(1, count)) })

export const Track = <M>(h: Html.H<M>, o: TrackOptions) =>
  h.ol.class("p-track").attr("data-axis", o.axis).attr("aria-label", o.label)

export const Point = <M>(h: Html.H<M>, o: PointOptions = {}) =>
  signal(h.li.class("p-point"), o.signal).attr("data-axis", o.axis).attr("aria-description", describeSignal(o.signal))

/** A block of code, numbered. Children are `CodeLine`s. */
export const Code = <M>(h: Html.H<M>, label: string) =>
  h.pre.class("p-code").attrs({ role: "region", "aria-label": label })

/** Children are `Token`s, or the line's text. */
export const CodeLine = <M>(h: Html.H<M>, o: CodeLineOptions) =>
  signal(h.code.class("p-code-line"), o.signal)
    .attr("data-number", String(o.number))
    .attr("data-dimmed", o.dimmed === true ? "" : undefined)
    .attr("aria-description", describeSignal(o.signal))

export const Token = <M>(h: Html.H<M>, kind: TokenKind, value: string) =>
  kind === "plain" ? h.span.children(value) : h.span.class("p-tok").attr("data-kind", kind).children(value)
