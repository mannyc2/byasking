/**
 * Draws a beat's diagram with `@tutor/diagram`, in the tutor's look and with its parts still there to press. It brings
 * every type with it, so `DrawBoard` loads it and nothing else here imports it.
 */
import * as Part from "@effect-diagram/doc/Part"
import * as Look from "@effect-diagram/scene/Look"
import * as Scene from "@effect-diagram/scene/Scene"
import type { TextMetrics } from "@effect-diagram/text/Text"
import { signalHue } from "@tutor/design-system/options"
import { opacity } from "@tutor/design-system/tokens"
import {
  checkDiagram,
  drawDiagramResponsive,
  encodeModel,
  type ParsedDiagram,
  parseDiagramSource
} from "@tutor/diagram/engine"
import { partKey, signalRules, tutorLook } from "@tutor/diagram/look"
import { partWords } from "@tutor/diagram/outline"
import { simpleToFlowchart } from "@tutor/diagram/simple"
import type { DiagramSource } from "@tutor/diagram/types"
import { Effect, Option, Struct } from "effect"
import { type Board, type BoardPart, type BoardSpec, BoardUndrawn } from "./Board.ts"

/** The beat's own nodes and edges as a flowchart, with the board's shapes and groups. An edge's words are for hearing. */
const sourceOf = ({ board, diagram: { edges, label, nodes, signals, spec } }: BoardSpec): DiagramSource => {
  if (spec !== undefined) return spec
  const { direction, groups = [], shapes = {} } = board ?? {}
  const chart = simpleToFlowchart({
    _tag: "Simple",
    label,
    nodes,
    edges: edges.map(Struct.omit(["words"])),
    signals,
    ...(direction === undefined ? {} : { direction })
  })
  const model = {
    ...chart,
    nodes: chart.nodes.map((node) => {
      const shape = shapes[node.id]
      const group = groups.find((each) => each.nodes.some((id) => id === node.id))
      return {
        ...node,
        ...(shape === undefined ? {} : { shape }),
        ...(group === undefined ? {} : { group: group.id })
      }
    }),
    ...(groups.length === 0 ? {} : { groups: groups.map((group) => ({ id: group.id, label: group.label })) })
  }
  return { _tag: "Model", type: "flowchart", model }
}

/** The tutor's look, with the beat's signals on a diagram that isn't ours, and what carries none stepping back. */
const lookFor = ({ diagram: { nodes, signals, spec }, dims }: BoardSpec): Look.Look => {
  const marked = Object.entries(signals).flatMap(([id, signal]) =>
    signalHue(signal) === undefined ? [] : [id, partKey(id)]
  )
  const own = nodes.some(({ madeBy }) => madeBy === "learner")
  const inFull = { opacity: 1 }
  return Look.merge(tutorLook, {
    rules: [
      ...(dims && (own || marked.length > 0) ? [Look.rule({}, { opacity: opacity.dimmed })] : []),
      ...(marked.length === 0 ? [] : [Look.rule({ ids: marked }, inFull)]),
      Look.rule({ class: "made-learner" }, inFull),
      ...(spec === undefined ? [] : signalRules(signals))
    ]
  })
}

type Place = BoardPart["place"]

const areaOf = ({ height, width }: Place) => width * height
const overlap = (a: Place, b: Place): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

/** Part of another's box, or most of one its own size: a group around its nodes, or the slices of a pie. */
const isOver = (a: Place, b: Place): boolean => areaOf(b) <= areaOf(a) * 1.25 && overlap(a, b) > areaOf(b) / 10

/** Room around words, so they're as easy to press as a small button. */
const AROUND = 4

/**
 * The parts to press. A line between two parts isn't one, unless the lines are told in order, as a sequence's messages
 * are. A part others lie over is pressed by its first words, so it never covers them.
 */
const partsOf = (scene: Scene.Scene, { diagram, model, type }: ParsedDiagram, ours: boolean): Array<BoardPart> => {
  const isLine = new Set(
    diagram.collections
      .filter(({ ends, key }) => {
        const told = diagram.catalog.collections.find((collection) => collection.key === key)
        return ends !== undefined && told?.order !== true
      })
      .map(({ key }) => key)
  )
  // Asked for by its marks alone: an id can name a mark and the whole part it's in.
  const around = (marks: ReadonlyArray<Scene.Mark>, room = 0) => Scene.boundsOf({ ...scene, marks }, undefined, room)
  const isSaid = (text: string) =>
    scene.marks.some((mark) => mark._tag === "Text" && mark.lines.join(" ").includes(text))
  const found = Scene.parts(scene).flatMap(({ box, part }) => {
    const ref = Option.getOrUndefined(Part.fromKey(part))
    if (ref === undefined || isLine.has(ref.collection)) return []
    const text = partWords(diagram, model, part)
    const marks = scene.marks.filter((mark) => mark.part === part)
    // With no words of its own there's only its id to call it by, and the learner never saw that.
    if (text === part || (text === ref.id && !isSaid(text))) return []
    const body = marks.filter(({ role }) => role !== "edge")
    // The line that ties a tree's entry to its parent is no part of what's pressed.
    const tied = body.length < marks.length && body.some(({ role }) => role === "node")
    const id = ours && type === "flowchart" ? ref.id : part
    return [{ id, text, box: tied ? around(body) : box, words: marks.find(({ _tag }) => _tag === "Text") }]
  })
  return found.map(({ box, id, text, words }) => {
    const covered = found.some((other) => other.id !== id && isOver(box, other.box))
    const { height, width, x, y } = covered && words !== undefined ? around([words], AROUND) : box
    return { id, text, place: { x, y, width, height } }
  })
}

/** Draws it for one width. A model with faults the engine can mend for certain is drawn mended. */
export const draw = (spec: BoardSpec): Effect.Effect<Board, BoardUndrawn, TextMetrics> =>
  Effect.gen(function* () {
    const { width } = spec
    const look = lookFor(spec)
    const given = sourceOf(spec)
    const { ok, salvaged, summary, type } = yield* checkDiagram(given, { look, width })
    if (!ok && (salvaged === undefined || type === null)) return yield* new BoardUndrawn({ problem: summary })
    const source: DiagramSource = ok || type === null ? given : { _tag: "Model", type, model: salvaged }
    const parsed = yield* Effect.fromResult(parseDiagramSource(source))
    const forms = yield* drawDiagramResponsive(source, { look, min: width, max: width })
    const form = forms.at(-1)
    if (form === undefined) return yield* new BoardUndrawn({ problem: "nothing in it fits the page" })
    const parts = partsOf(form.scene, parsed, spec.diagram.spec === undefined)
    return {
      beat: spec.beat,
      scene: form.scene,
      parts,
      type: parsed.type,
      model: encodeModel(parsed.type, parsed.model)
    }
  }).pipe(
    Effect.mapError((error) => (error._tag === "BoardUndrawn" ? error : new BoardUndrawn({ problem: error.message })))
  )
