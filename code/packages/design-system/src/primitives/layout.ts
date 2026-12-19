/**
 * Layout primitives. Each is a decorator: it takes any element builder and
 * returns the same builder with one `p-` class and its options as data
 * attributes, so any element can be a stack, a row or a box, and the
 * caller keeps chaining `.children()`, `.on()`, `.attr()`.
 *
 *   stack(h.section, { gap: 4 }).children(...)
 *   box(stack(h.article, { gap: 3 }), { pad: 6, surface: "surface", line: true })
 *
 * The capitalised forms (`Stack(h, …)`) are the same thing on a `div`.
 */
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Radius, Space } from "../tokens.ts"

/** Any HTML element builder. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type El = Html.VoidElement<any, any, any, any, any>
/** An element builder that takes children. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ElWithChildren = Html.Element<any, any, any, any, any>

/**
 * A decorator: takes a builder and gives the same builder back. `h.div` is
 * a callable shorthand, so the first overload unwraps it to the plain
 * builder; anything already chained (`h.div.class(…)`) takes the second.
 */
export interface Decorator<O> {
  <B extends ElWithChildren>(el: View.Shorthand<B>, o?: O): B
  <B extends El>(el: B, o?: O): B
}
/** Same, for decorators whose option is required. */
export interface DecoratorWith<O> {
  <B extends ElWithChildren>(el: View.Shorthand<B>, o: O): B
  <B extends El>(el: B, o: O): B
}
export const decorator = <O>(f: (el: El, o: O | undefined) => El): Decorator<O> => f as unknown as Decorator<O>
export const decoratorWith = <O>(f: (el: El, o: O) => El): DecoratorWith<O> => f as unknown as DecoratorWith<O>

export type Align = "start" | "center" | "end" | "stretch" | "baseline"
export type Justify = "start" | "center" | "end" | "between"

const gapAttr = (gap: Space | undefined) => (gap === undefined ? undefined : String(gap))

/** Children in a column, `gap` apart. */
export interface StackOptions {
  readonly gap?: Space
  readonly align?: Align
}
export const stack = decorator<StackOptions>((el, o = {}) =>
  el.class("p-stack").attr("data-gap", gapAttr(o.gap)).attr("data-align", o.align)
)

/** Children in a line, `gap` apart, vertically centred unless `align` says otherwise. */
export interface RowOptions {
  readonly gap?: Space
  readonly align?: Align
  readonly justify?: Justify
  readonly wrap?: boolean
}
export const row = decorator<RowOptions>((el, o = {}) =>
  el
    .class("p-row")
    .attr("data-gap", gapAttr(o.gap))
    .attr("data-align", o.align)
    .attr("data-justify", o.justify)
    .attr("data-wrap", o.wrap === true ? "" : undefined)
)

/**
 * A grid. With `cols`, a fixed number of equal columns; otherwise as many
 * columns of at least `min` px as fit, which is how it stays one column on
 * a phone.
 */
export const gridMins = [160, 200, 240, 280, 320, 360] as const
export type GridMin = (typeof gridMins)[number]

export interface GridOptions {
  readonly gap?: Space
  readonly min?: GridMin
  readonly cols?: 2 | 3 | 4
}
export const grid = decorator<GridOptions>((el, o = {}) =>
  el
    .class("p-grid")
    .attr("data-gap", gapAttr(o.gap))
    .attr("data-cols", o.cols === undefined ? undefined : String(o.cols))
    .attr("data-min", o.min === undefined ? undefined : String(o.min))
)

/** Padding, an optional surface, an optional hairline. The only container. */
export interface BoxOptions {
  readonly pad?: Space
  readonly surface?: "surface" | "sunken" | "ground"
  readonly line?: boolean
  readonly radius?: Radius
  /** Cap the width at the reading measure. */
  readonly measure?: boolean
}
export const box = decorator<BoxOptions>((el, o = {}) =>
  el
    .class("p-box")
    .attr("data-pad", gapAttr(o.pad))
    .attr("data-surface", o.surface)
    .attr("data-line", o.line === true ? "" : undefined)
    .attr("data-radius", o.radius === undefined ? undefined : String(o.radius))
    .attr("data-measure", o.measure === true ? "" : undefined)
)

/** Takes the free space in a row or stack. */
export const grow = decorator<void>((el) => el.class("p-grow"))

export const Stack = <M>(h: Html.H<M>, o: StackOptions = {}) => stack(h.div, o)
export const Row = <M>(h: Html.H<M>, o: RowOptions = {}) => row(h.div, o)
export const Grid = <M>(h: Html.H<M>, o: GridOptions = {}) => grid(h.div, o)
export const Box = <M>(h: Html.H<M>, o: BoxOptions = {}) => box(h.div, o)
export const Spacer = <M>(h: Html.H<M>) => grow(h.div).attr("aria-hidden", "true")

/** A hairline. `space` is the margin either side. */
export const Divider = <M>(
  h: Html.H<M>,
  o: { readonly space?: Space; readonly axis?: "horizontal" | "vertical" } = {}
) => h.hr.class("p-divider").attr("data-space", gapAttr(o.space)).attr("data-axis", o.axis)
