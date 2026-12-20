/** The stage's parts on the web. */
import type { Html } from "effect/ui/html"
import { Input } from "effect/ui/kit"
import { describeSignal } from "../options/signal.ts"
import {
  type CodeLineEdit,
  codeLineName,
  type CodeLineOptions,
  type NodeOptions,
  type PointOptions,
  type SceneOptions,
  type TokenKind,
  type TrackOptions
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

/** The field of a line the learner can change. The line scrolls with the rest of the block, however long it gets. */
const LineField = <M>(h: Html.H<M>, o: CodeLineOptions<M>, { onCancel, onSubmit, onUpdate, value }: CodeLineEdit<M>) =>
  Input(h, {
    element: h.input
      .class("p-code-input")
      .attrs({ type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false" })
      .attrs({ "aria-label": codeLineName(o), "aria-description": describeSignal(o.signal) })
      .on(
        "keydown",
        ({ composing, key }) => {
          // A Return or Escape while an input method is composing is for the input method.
          if (composing) return undefined
          return key === "Enter" ? onSubmit?.() : key === "Escape" ? onCancel : undefined
        },
        { preventDefault: true }
      ),
    props: { value },
    onUpdate: (typed) => onUpdate(typed.value)
  })

/** Children are `Token`s, or the line's text. An editable line draws its own field and takes none. */
export const CodeLine = <M>(h: Html.H<M>, o: CodeLineOptions<M>) => {
  const line = signal(h.code.class("p-code-line"), o.signal)
    .attr("data-number", String(o.number))
    .attr("data-dimmed", o.dimmed === true ? "" : undefined)
  return o.editable === undefined
    ? line.attr("aria-description", describeSignal(o.signal))
    : line.attr("data-editable", "").children(LineField(h, o, o.editable))
}

export const Token = <M>(h: Html.H<M>, kind: TokenKind, value: string) =>
  kind === "plain" ? h.span.children(value) : h.span.class("p-tok").attr("data-kind", kind).children(value)
