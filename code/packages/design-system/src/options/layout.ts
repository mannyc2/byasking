/** What the layout primitives take, on every surface. The views are in `web/` and `native/`. */
import type { Radius, Space } from "../tokens.ts"

export type Align = "start" | "center" | "end" | "stretch" | "baseline"
export type Justify = "start" | "center" | "end" | "between"

/** What each word is in flexbox, which every surface lays out with. */
export const flexAlign = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline"
} as const satisfies Record<Align, string>

export const flexJustify = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between"
} as const satisfies Record<Justify, string>

export type Axis = "horizontal" | "vertical"

/** Children in a column, `gap` apart. */
export interface StackOptions {
  readonly gap?: Space
  readonly align?: Align
}

/** Children in a line, `gap` apart, vertically centred unless `align` says otherwise. */
export interface RowOptions {
  readonly gap?: Space
  readonly align?: Align
  readonly justify?: Justify
  readonly wrap?: boolean
}

export const gridMins = [160, 200, 240, 280, 320, 360] as const
export type GridMin = (typeof gridMins)[number]

/**
 * Equal cells. With `cols`, a fixed number of columns; otherwise as many
 * columns of at least `min` px as fit, which is how it stays one column on
 * a phone.
 */
export interface GridOptions {
  readonly gap?: Space
  readonly min?: GridMin
  readonly cols?: 2 | 3 | 4
}

/** Padding, an optional surface, an optional hairline. The only container. */
export interface BoxOptions {
  readonly pad?: Space
  readonly surface?: "surface" | "sunken" | "ground"
  readonly line?: boolean
  readonly radius?: Radius
  /** Cap the width at the reading measure. */
  readonly measure?: boolean
}

/** A hairline. `space` is the margin either side. */
export interface DividerOptions {
  readonly space?: Space
  readonly axis?: Axis
}
