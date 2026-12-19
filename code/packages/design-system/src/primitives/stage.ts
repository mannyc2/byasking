/**
 * Stage primitives. The stage is a pure function of (scene, step): these
 * draw the parts, and a scene composes them. An argument map is
 * `Row` of `Node`s, a `Join`, and a `Node`; a timeline is a `Track` of
 * `Point`s; a code walk-through is `Code` of `CodeLine`s. None of them
 * knows what a premise is.
 */
import type { Html } from "effect/ui/html"
import { describeSignal, type Signal, signal } from "./signal.ts"

/**
 * The stage's frame. Light, like every reading surface. Set `focusing`
 * when some parts carry a signal: the parts without one dim, so the eye
 * goes to what the tutor is pointing at.
 */
export const Scene = <M>(h: Html.H<M>, o: { readonly label: string; readonly focusing?: boolean }) =>
  h.section
    .class("p-scene")
    .attr("aria-label", o.label)
    .attr("data-focusing", o.focusing === true ? "" : undefined)

/** The scene's top line: where you are, the step, controls. */
export const SceneBar = <M>(h: Html.H<M>) => h.div.class("p-scene-bar")
/** The scene's content, centred in the space left. */
export const SceneBody = <M>(h: Html.H<M>) => h.div.class("p-scene-body")

/**
 * One thing on the stage: a premise, a claim, a step, an option. Pressable
 * when given `onPress`, and then a real button.
 */
export const Node = <M>(
  h: Html.H<M>,
  o: {
    readonly signal?: Signal | undefined
    readonly onPress?: M | undefined
    /** Set in the reading face, for quoted text. */
    readonly reading?: boolean
    /** Picked by the learner as (part of) an answer: a 2 px ink ring. */
    readonly selected?: boolean
  } = {}
) => {
  const base = o.onPress === undefined ? h.div : h.button.attr("type", "button").on("click", o.onPress)
  return signal(base.class("p-node"), o.signal)
    .attr("data-role", o.reading === true ? "reading" : undefined)
    .attr("data-selected", o.selected === true ? "" : undefined)
    .attr(
      "aria-pressed",
      o.onPress === undefined || o.selected === undefined ? undefined : o.selected ? "true" : "false"
    )
    .attr("aria-description", describeSignal(o.signal))
}

/** A bracket joining `count` equal columns above to one thing below. */
export const Join = <M>(h: Html.H<M>, count: number) =>
  h.div
    .class("p-join")
    .attr("aria-hidden", "true")
    .style({ "--count": String(count) })

/** Ordered points on a line: a timeline, the steps of a proof. */
export const Track = <M>(h: Html.H<M>, o: { readonly axis?: "horizontal" | "vertical"; readonly label: string }) =>
  h.ol.class("p-track").attr("data-axis", o.axis).attr("aria-label", o.label)

/** One point on a `Track`. */
export const Point = <M>(h: Html.H<M>, s?: Signal) =>
  signal(h.li.class("p-point"), s).attr("aria-description", describeSignal(s))

/** A block of code, numbered. Children are `CodeLine`s. */
export const Code = <M>(h: Html.H<M>, label: string) => h.pre.class("p-code").attr("aria-label", label)

/** One line of code. A signal highlights it; a `focusing` scene dims the others. */
export const CodeLine = <M>(h: Html.H<M>, s?: Signal) => signal(h.code.class("p-code-line"), s)

export type TokenKind = "keyword" | "name" | "string" | "comment" | "plain"
/** A coloured run inside a code line. Colour here is quiet: weight and greys, one hue for names. */
export const Token = <M>(h: Html.H<M>, kind: TokenKind, value: string) =>
  kind === "plain" ? h.span.children(value) : h.span.class("p-tok").attr("data-kind", kind).children(value)
