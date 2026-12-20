/**
 * Layout primitives as native views. Like the web's, each is a decorator:
 * it takes any element builder and gives the same one back, styled.
 */
import type { Native } from "@effect/ui-native"
import { Array as Arr } from "effect"
import type { View } from "effect/ui"
import type {
  Align,
  BoxOptions,
  DividerOptions,
  GridOptions,
  Justify,
  RowOptions,
  StackOptions
} from "../options/layout.ts"
import { layout, radius, space, type } from "../tokens.ts"
import { color } from "./theme.ts"

/** Any native element builder. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type El = Native.Element<any, any, any, any, any, any>
/** One that takes children, which `h` gives as a callable shorthand. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ElWithChildren = Native.ViewElement<any, any, any, any, any> | Native.TextElement<any, any, any, any>

export interface Decorator<O> {
  <B extends ElWithChildren>(el: View.Shorthand<B>, o?: O): B
  <B extends El>(el: B, o?: O): B
}
// SAFETY: `f` only chains attributes or styles, which return the builder they were called on, so the caller's own
// builder type comes back. The shorthand overload holds because a shorthand is a callable builder.
export const decorator = <O>(f: (el: El, o: O | undefined) => El): Decorator<O> => f as unknown as Decorator<O>

const alignItems = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline"
} as const satisfies Record<Align, Native.LayoutStyle["alignItems"]>

const justifyContent = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between"
} as const satisfies Record<Justify, Native.LayoutStyle["justifyContent"]>

export const stack = decorator<StackOptions>((el, o = {}) =>
  el.style({ flexDirection: "column", gap: space[o.gap ?? 0], alignItems: alignItems[o.align ?? "stretch"] })
)

export const row = decorator<RowOptions>((el, o = {}) =>
  el.style({
    flexDirection: "row",
    gap: space[o.gap ?? 0],
    alignItems: alignItems[o.align ?? "center"],
    justifyContent: justifyContent[o.justify ?? "start"],
    flexWrap: o.wrap === true ? "wrap" : "nowrap"
  })
)

export const box = decorator<BoxOptions>((el, o = {}) =>
  el.style({
    padding: space[o.pad ?? 0],
    borderRadius: radius[o.radius ?? 0],
    ...(o.surface === undefined ? {} : { backgroundColor: color[o.surface] }),
    ...(o.line === true ? { borderWidth: 1, borderColor: color.line } : {}),
    ...(o.measure === true ? { maxWidth: layout.measure * type.body[0] } : {})
  })
)

/** Takes the free space in a row or stack. */
export const grow = decorator<void>((el) => el.style({ flexGrow: 1, flexShrink: 1, flexBasis: 0 }))

export const Stack = <M>(h: Native.Tags<M>, o: StackOptions = {}) => stack(h.view, o)
export const Row = <M>(h: Native.Tags<M>, o: RowOptions = {}) => row(h.view, o)
export const Box = <M>(h: Native.Tags<M>, o: BoxOptions = {}) => box(h.view, o)
export const Spacer = <M>(h: Native.Tags<M>) => grow(h.view)

/**
 * Equal cells, one per entry. React Native has no grid, so `cols` draws rows
 * of that many cells, and `min` wraps cells that share each line's width. A
 * last line with fewer cells stretches them, which the web doesn't.
 */
export const Grid = <M, R = never>(
  h: Native.Tags<M>,
  o: GridOptions,
  cells: ReadonlyArray<Native.NoTextInput<M, R>>
) => {
  const gap = o.gap ?? 0
  const drawn = cells.filter((cell) => cell !== false && cell !== null && cell !== undefined)
  const cols = o.cols
  if (cols === undefined) {
    return Row(h, { gap, align: "stretch", wrap: true }).children(
      drawn.map((cell, i) =>
        h.view
          .key(`cell-${i}`)
          .style({ flexGrow: 1, flexShrink: 1, flexBasis: o.min ?? 240, maxWidth: "100%" })
          .children(cell)
      )
    )
  }
  return Stack(h, { gap }).children(
    Arr.chunksOf(drawn, cols).map((line, i) =>
      Row(h, { gap, align: "stretch" })
        .key(`line-${i}`)
        .children(Arr.makeBy(cols, (j) => grow(h.view).key(`cell-${j}`).children(line[j])))
    )
  )
}

export const Divider = <M>(h: Native.Tags<M>, o: DividerOptions = {}) =>
  o.axis === "vertical"
    ? h.view.style({
        width: 1,
        alignSelf: "stretch",
        marginHorizontal: space[o.space ?? 0],
        backgroundColor: color.line
      })
    : h.view.style({ height: 1, marginVertical: space[o.space ?? 0], backgroundColor: color.line })
