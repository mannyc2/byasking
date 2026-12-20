/**
 * Layout primitives in cells. Each is a decorator, as on the other
 * surfaces: it takes any element builder and gives the same one back, styled.
 */
import type { OpenTui } from "@effect/ui-opentui"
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
import { layout } from "../tokens.ts"
import { color, columns, rows } from "./theme.ts"

/** Any box builder. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type El = OpenTui.LayoutElement<any, any, any, any, any, OpenTui.TagStyleMap["box"]>

export interface Decorator<O> {
  <B extends El>(el: View.Shorthand<B>, o?: O): B
  <B extends El>(el: B, o?: O): B
}
// SAFETY: `f` only chains styles, which return the builder they were called on, so the caller's own builder type comes
// back. The shorthand overload holds because a shorthand is a callable builder.
const decorator = <O>(f: (el: El, o: O | undefined) => El): Decorator<O> => f as unknown as Decorator<O>

const alignItems = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "flex-start"
} as const satisfies Record<Align, string>

const justifyContent = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between"
} as const satisfies Record<Justify, string>

export const stack = decorator<StackOptions>((el, o = {}) =>
  el.style({ flexDirection: "column", rowGap: rows(o.gap), alignItems: alignItems[o.align ?? "stretch"] })
)

export const row = decorator<RowOptions>((el, o = {}) =>
  el.style({
    flexDirection: "row",
    columnGap: columns(o.gap),
    alignItems: alignItems[o.align ?? "center"],
    justifyContent: justifyContent[o.justify ?? "start"],
    flexWrap: o.wrap === true ? "wrap" : "no-wrap"
  })
)

/** The measure in columns. A column of terminal text is about half an em wide. */
export const MEASURE = layout.measure * 2

export const box = decorator<BoxOptions>((el, o = {}) =>
  el.style({
    // The line takes a cell of its own, so it stands in for a row of the padding.
    paddingY: Math.max(0, rows(o.pad) - (o.line === true ? 1 : 0)),
    paddingX: Math.max(o.line === true ? 1 : 0, columns(o.pad)),
    ...(o.surface === undefined ? {} : { backgroundColor: color[o.surface] }),
    ...(o.line === true ? { border: true, borderStyle: "rounded", borderColor: color.line } : {}),
    ...(o.measure === true ? { maxWidth: MEASURE } : {})
  })
)

/** Takes the free space in a row or stack. */
export const grow = decorator<void>((el) => el.style({ flexGrow: 1, flexShrink: 1, flexBasis: 0 }))

export const Stack = <M>(h: OpenTui.Tags<M>, o: StackOptions = {}) => stack(h.box, o)
export const Row = <M>(h: OpenTui.Tags<M>, o: RowOptions = {}) => row(h.box, o)
export const Box = <M>(h: OpenTui.Tags<M>, o: BoxOptions = {}) => box(h.box, o)
export const Spacer = <M>(h: OpenTui.Tags<M>) => grow(h.box)

/** A cell's least width in columns: eight pixels each. */
const MIN_COLUMN = 8

/**
 * Equal cells, one per entry. `cols` draws rows of that many, and `min` wraps
 * cells that share each line's width. A last line with fewer cells stretches them.
 */
export const Grid = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: GridOptions,
  cells: ReadonlyArray<OpenTui.NoTextInput<M, R>>
) => {
  const gap = o.gap ?? 0
  const drawn = cells.filter((cell) => cell !== false && cell !== null && cell !== undefined)
  const cols = o.cols
  if (cols === undefined) {
    return Row(h, { gap, align: "stretch", wrap: true })
      .style({ rowGap: rows(gap) })
      .children(
        drawn.map((cell, i) =>
          h.box
            .key(`cell-${i}`)
            .style({ flexGrow: 1, flexShrink: 1, flexBasis: (o.min ?? 240) / MIN_COLUMN })
            .children(cell)
        )
      )
  }
  return Stack(h, { gap }).children(
    Arr.chunksOf(drawn, cols).map((line, i) =>
      Row(h, { gap, align: "stretch" })
        .key(`line-${i}`)
        .children(Arr.makeBy(cols, (j) => grow(h.box).key(`cell-${j}`).children(line[j])))
    )
  )
}

export const Divider = <M>(h: OpenTui.Tags<M>, o: DividerOptions = {}) =>
  o.axis === "vertical"
    ? h.box.style({
        width: 1,
        alignSelf: "stretch",
        marginX: columns(o.space),
        border: ["left"],
        borderColor: color.line
      })
    : h.box.style({ height: 1, flexShrink: 0, marginY: rows(o.space), border: ["top"], borderColor: color.line })
