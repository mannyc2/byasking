/**
 * Where effect-diagram puts a map's cards, and the lines it runs between them. The cards are our own HTML, so only their
 * sizes go in, and only places and paths come out.
 */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Kernel from "@effect-diagram/doc/Kernel"
import * as Scene from "@effect-diagram/scene/Scene"
import * as Text from "@effect-diagram/text/Text"
import { Flowchart, type Model_ as FlowchartModel } from "@effect-diagram/types/types/flowchart"
import { Effect, Option } from "effect"
import type { MapEdge } from "./skill-map.logic.ts"

export interface MapCard {
  readonly key: string
  readonly name: string
  readonly badge: boolean
}

interface CardSize {
  readonly key: string
  readonly height: number
}

export interface Place {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface MapLine extends MapEdge {
  readonly line: string
  readonly head: string
}

export interface MapDrawing {
  readonly width: number
  readonly height: number
  readonly places: ReadonlyMap<string, Place>
  readonly lines: ReadonlyArray<MapLine>
}

/** How wide the cards are, and how many letters of a name fit on a line beside the ring, wide ones too. */
interface CardShape {
  readonly width: number
  readonly letters: number
}
const ROOMY: CardShape = { width: 288, letters: 28 }
/** For a map that spreads out: taller cards, so three stand side by side where two did. */
const NARROW: CardShape = { width: 208, letters: 16 }
/** The widest map drawn with roomy cards: two of them side by side. */
const TWO_ABREAST = 680

const LINE_HEIGHT = 19
/** What a card's edges take, above and below its words. */
const CARD_PADDING = 26
const CARD_LEAST = 64
const BADGE_HEIGHT = 28

/** How many lines a name takes on its card, breaking between words as the browser does. */
const nameLines = (name: string, letters: number): number => {
  let lines = 1
  let used = 0
  for (const word of name.split(/\s+/)) {
    const next = used === 0 ? word.length : used + 1 + word.length
    if (next > letters && used > 0) {
      lines += 1
      used = word.length
    } else used = next
  }
  return lines
}

const cardHeight = ({ badge, name }: MapCard, { letters }: CardShape): number =>
  Math.max(CARD_LEAST, nameLines(name, letters) * LINE_HEIGHT + CARD_PADDING + (badge ? BADGE_HEIGHT : 0))

/** Room for any course's map to take the wide form. The page shrinks one that's too wide for it, then scrolls it. */
const ROOM = 20_000
const IN_ONE_GO: Kernel.Limits = { sliceMs: 1000, maxParts: 4000, maxSource: 400_000 }

/** Every card of one height is one rule, so the engine keeps the sizes given. */
const sizeRules = (cards: ReadonlyArray<CardSize>, width: number) =>
  [...new Set(cards.map(({ height }) => height))].map((height) => ({
    _tag: "Size" as const,
    targets: { ids: cards.filter((card) => card.height === height).map(({ key }) => key) },
    width,
    height
  }))

const round = (n: number) => Math.round(n * 10) / 10

/** A scene's outline as an SVG path: each contour starts at a point, then goes on by cubic curves. */
const pathOf = ({ contours }: Scene.Outline): string =>
  contours
    .map(({ closed, points }) => {
      const at = (i: number) => `${round(points[i] ?? 0)} ${round(points[i + 1] ?? 0)}`
      const curves: Array<string> = []
      for (let i = 2; i + 5 < points.length; i += 6) curves.push(`C${at(i)} ${at(i + 2)} ${at(i + 4)}`)
      return `M${at(0)}${curves.join("")}${closed ? "Z" : ""}`
    })
    .join("")

const drawingOf = (scene: Scene.Scene, edges: ReadonlyArray<MapEdge>): MapDrawing => {
  const outlines = new Map(
    scene.marks.flatMap((mark) => (mark._tag === "Path" ? [[mark.id, pathOf(mark.outline)] as const] : []))
  )
  const places = new Map(
    Scene.parts(scene).flatMap(({ box, part }) =>
      part.startsWith("nodes/") ? [[part.slice("nodes/".length), box] as const] : []
    )
  )
  return {
    width: scene.width,
    height: scene.height,
    places,
    lines: edges.flatMap(({ from, to }) => {
      const line = outlines.get(`edges/${from}->${to}`)
      return line === undefined ? [] : [{ from, to, line, head: outlines.get(`edges/${from}->${to}#head0`) ?? "" }]
    })
  }
}

const drawAs = (
  shape: CardShape,
  named: ReadonlyArray<MapCard>,
  edges: ReadonlyArray<MapEdge>
): MapDrawing | undefined => {
  const cards = named.map((card) => ({ key: card.key, height: cardHeight(card, shape) }))
  const model: FlowchartModel = {
    nodes: cards.map(({ key }) => ({ id: key, label: key })),
    edges: edges.map(({ from, to }) => ({ from, to })),
    layout: { direction: "TB", spacing: { node: 28, rank: 40 }, rules: sizeRules(cards, shape.width) }
  }
  return Diagram.draw(Flowchart, model, { width: ROOM }).pipe(
    Effect.map(({ scene }) => drawingOf(scene, edges)),
    Effect.provideService(Kernel.Budget, IN_ONE_GO),
    Effect.provideService(Text.TextMetrics, Text.metricsBuiltin),
    Effect.option,
    Effect.runSync,
    Option.getOrUndefined
  )
}

/**
 * The edges nothing else on the map already says: when C needs B and B needs A, a line from A to C adds nothing, and the
 * room it takes pushes the cards out of line.
 */
export const plainEdges = (edges: ReadonlyArray<MapEdge>): ReadonlyArray<MapEdge> => {
  const opens = new Map<string, Array<string>>()
  for (const { from, to } of edges) opens.set(from, [...(opens.get(from) ?? []), to])
  const goesRound = ({ from, to }: MapEdge): boolean => {
    const seen = new Set<string>()
    const ahead = (opens.get(from) ?? []).filter((next) => next !== to)
    for (let at = ahead.pop(); at !== undefined; at = ahead.pop()) {
      if (at === to) return true
      if (seen.has(at)) continue
      seen.add(at)
      ahead.push(...(opens.get(at) ?? []))
    }
    return false
  }
  return edges.filter((edge) => !goesRound(edge))
}

const draw = (cards: ReadonlyArray<MapCard>, edges: ReadonlyArray<MapEdge>): MapDrawing | undefined => {
  const roomy = drawAs(ROOMY, cards, edges)
  return roomy === undefined || roomy.width <= TWO_ABREAST ? roomy : drawAs(NARROW, cards, edges)
}

/** The maps drawn last. A map is drawn again as the pointer moves over it, and only its cards' looks change then. */
const drawn = new Map<string, MapDrawing | undefined>()
const KEPT = 12

/** Takes a few milliseconds, once for each map. `undefined` when the engine can't draw it, so the rows show instead. */
export const mapDrawing = (cards: ReadonlyArray<MapCard>, edges: ReadonlyArray<MapEdge>): MapDrawing | undefined => {
  const key = JSON.stringify([
    cards.map(({ badge, key: id, name }) => [id, name, badge]),
    edges.map(({ from, to }) => [from, to])
  ])
  if (!drawn.has(key)) {
    const oldest = drawn.size >= KEPT ? drawn.keys().next().value : undefined
    if (oldest !== undefined) drawn.delete(oldest)
    drawn.set(key, draw(cards, edges))
  }
  return drawn.get(key)
}
