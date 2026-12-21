/**
 * The lesson's drawing, as an effect-diagram scene: the first square, the learner's own square for a side they tried,
 * and the tilted square on the diagonal. It's built from marks and painted with `tutorLook`, so each signal has the
 * hue and the form it has on every stage, light and dark: a link outlines, the learner's own is dashed and never
 * filled, agreement rings, and a count that doesn't fit is marked, never struck (decisions 3, 15 and 19).
 */
import * as Scene from "@effect-diagram/scene/Scene"
import * as Text from "@effect-diagram/text/Text"
import { tutorLook } from "@tutor/diagram/look"
import { family } from "@tutor/design-system/tokens"
import {
  areaOf,
  beatOf,
  FIRST_SIDE,
  LONGEST_SIDE,
  misses,
  numberWords,
  type SandboxModel,
  smallSquares
} from "./sandbox.logic.ts"

/** One small square, in px: large enough that its small squares can be counted at a glance. */
const UNIT = 42
const LEFT = 44
const TOP = 20
export const FIGURE_WIDTH = LEFT + LONGEST_SIDE * UNIT + 120
export const FIGURE_HEIGHT = TOP + LONGEST_SIDE * UNIT + 40

/**
 * The tutor look's palette names for each signal's line, fill and text: `categorical` and `sequential` in the order
 * `@tutor/diagram/look` gives them, and link1's text from `diverging`.
 */
const INK = {
  link1: { line: "categorical.0", fill: "sequential.7", text: "diverging.0" },
  agree: { line: "categorical.7", fill: "sequential.11" },
  conflict: { line: "categorical.6", fill: "sequential.12", text: "danger" }
} as const

const LABEL: Text.Font = { family: family.ui, size: 16, weight: 600, lineHeight: 22 / 16 }

const at = (x: number, y: number) => Scene.point(LEFT + x * UNIT, TOP + y * UNIT)

const label = (
  id: string,
  words: string,
  [x, y]: readonly [number, number],
  anchor: Scene.Text["anchor"],
  fill: string
): Scene.Mark => {
  const { lines, widths } = Text.measureBuiltin({ text: words, font: LABEL })
  return { _tag: "Text", id, role: "label", x, y, lines, widths, font: LABEL, anchor, paint: { fill } }
}

const line = (id: string, from: Scene.Point, to: Scene.Point, paint: Scene.Paint): Scene.Mark => ({
  _tag: "Path",
  id,
  role: "grid",
  outline: Scene.polyline([from, to]),
  paint
})

/** Lines across a square of `side` at each whole unit inside it, so its small squares can be counted. */
const cells = (id: string, side: number, paint: Scene.Paint): ReadonlyArray<Scene.Mark> =>
  Array.from({ length: Math.ceil(side) - 1 }, (_, i) => i + 1).flatMap((n) => [
    line(`${id}/across-${n}`, at(0, n), at(side, n), paint),
    line(`${id}/down-${n}`, at(n, 0), at(n, side), paint)
  ])

const square = (id: string, side: number, paint: Scene.Paint, name: string): Scene.Mark => ({
  _tag: "Rect",
  id,
  role: "node",
  part: id,
  label: name,
  x: LEFT,
  y: TOP,
  width: side * UNIT,
  height: side * UNIT,
  paint
})

/** The ground it's drawn on, faint, as far as the longest side reaches. */
const PLANE = cells("plane", LONGEST_SIDE, { stroke: "grid", strokeWidth: 1 })

const FIRST: ReadonlyArray<Scene.Mark> = [
  square("first", FIRST_SIDE, { stroke: INK.link1.line, strokeWidth: 2, fill: INK.link1.fill }, "The first square"),
  ...cells("first", FIRST_SIDE, { stroke: INK.link1.line, strokeWidth: 1, opacity: 0.5 }),
  label("first/side", String(FIRST_SIDE), [LEFT - 10, TOP + UNIT + 5], "end", INK.link1.text)
]

const asked = (): ReadonlyArray<Scene.Mark> => [
  ...FIRST,
  label(
    "first/area",
    `area ${areaOf(FIRST_SIDE)}`,
    [LEFT + FIRST_SIDE * UNIT + 12, TOP + UNIT + 5],
    "start",
    INK.link1.text
  )
]

/** The learner's square: its count marked under it, the first square inside it, and its own dashed edge on top. */
const tried = (side: number): ReadonlyArray<Scene.Mark> => {
  const right = LEFT + side * UNIT
  return [
    square("count", side, { fill: INK.conflict.fill }, smallSquares(areaOf(side))),
    ...cells("count", side, { stroke: INK.conflict.line, strokeWidth: 1, opacity: 0.4 }),
    ...FIRST,
    square("yours", side, { stroke: "accent", strokeWidth: 2, dash: [6, 4], fill: "none" }, "Your square"),
    label("yours/side", numberWords(side), [LEFT + (side * UNIT) / 2, TOP + side * UNIT + 26], "middle", "text"),
    label(
      "count/area",
      `area ${numberWords(areaOf(side))}`,
      [right + 12, TOP + (side * UNIT) / 2 + 5],
      "start",
      INK.conflict.text
    )
  ]
}

/** The tilted square: its corners are the middles of the sides of the square with sides of 4. */
const TILTED = [at(2, 0), at(4, 2), at(2, 4), at(0, 2)]

const CHECK = [Scene.point(0, 6), Scene.point(5, 11), Scene.point(14, 0)]

const found = (): ReadonlyArray<Scene.Mark> => [
  square("doubled", 2 * FIRST_SIDE, { stroke: "border", strokeWidth: 1, fill: "none" }, "The square with sides of 4"),
  ...cells("doubled", 2 * FIRST_SIDE, { stroke: "border", strokeWidth: 1, opacity: 0.6 }),
  ...FIRST,
  {
    _tag: "Path",
    id: "tilted",
    role: "node",
    part: "tilted",
    label: "The square on the diagonal",
    outline: Scene.polyline(TILTED, { closed: true }),
    paint: { stroke: INK.agree.line, strokeWidth: 2, fill: INK.agree.fill, opacity: 0.9, effect: ["ring-gap", "ring"] }
  },
  {
    ...line("diagonal", at(0, 2), at(2, 0), { stroke: INK.link1.line, strokeWidth: 3 }),
    role: "edge",
    part: "diagonal"
  },
  label("tilted/area", "area 8", [LEFT + 4 * UNIT + 34, TOP + 2 * UNIT + 5], "start", "text"),
  {
    _tag: "Path",
    id: "tilted/check",
    role: "decoration",
    outline: Scene.polyline(CHECK.map(({ x, y }) => Scene.point(LEFT + 4 * UNIT + 14 + x, TOP + 2 * UNIT - 6 + y))),
    paint: { stroke: INK.agree.line, strokeWidth: 2, cap: "round", fill: "none" }
  }
]

/** What the drawing shows at a beat, for a screen reader: its name, and what's in it. */
export const figureWords = (model: Pick<SandboxModel, "tries">): { title: string; description: string } => {
  const side = misses(model).at(-1)
  switch (beatOf(model)) {
    case "ask":
      return { title: "A square with sides of 2", description: "A square with sides of 2, made of 4 small squares." }
    case "missed":
      return {
        title: `Your square with sides of ${numberWords(side ?? FIRST_SIDE)}`,
        description: `The first square sits in the corner of your square, which holds ${smallSquares(areaOf(side ?? FIRST_SIDE))}.`
      }
    case "found":
      return {
        title: "The square on the diagonal",
        description:
          "The first square's diagonal is the side of a tilted square. It holds four half squares, 8 in all, twice the first."
      }
  }
}

/** Each part's signal by its mark, which the page draws as `data-state` so a test or a style can find it. */
export const figureStates = (model: Pick<SandboxModel, "tries">): ReadonlyMap<string, string> => {
  switch (beatOf(model)) {
    case "ask":
      return new Map([["first", "link1"]])
    case "missed":
      return new Map([
        ["first", "link1"],
        ["yours", "own"],
        ["count", "conflict"],
        ["count/area", "conflict"]
      ])
    case "found":
      return new Map([
        ["first", "link1"],
        ["diagonal", "link1"],
        ["tilted", "agree"]
      ])
  }
}

/** The drawing at the lesson's beat, painted in the tutor's look. */
export const figureOf = (model: Pick<SandboxModel, "tries">): Scene.Scene => {
  const beat = beatOf(model)
  const marks = beat === "ask" ? asked() : beat === "found" ? found() : tried(misses(model).at(-1) ?? FIRST_SIDE)
  const words = figureWords(model)
  const drawn = Scene.overlay(Scene.empty(FIGURE_WIDTH, FIGURE_HEIGHT), [...PLANE, ...marks])
  return Scene.repaint(
    Scene.modify(drawn, () => words),
    tutorLook
  )
}
