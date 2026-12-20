import type { GraphOptions } from "@tutor/design-system/options"
import { edgeId, type SceneEdge, type ScenePart } from "../session-shell/beat.logic.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import { type StageContext, type StagePart, stageView } from "./stage.logic.ts"

const asQuote = (text: string) => quoted(text.replace(/[.:;,]$/, ""))

/** An edge as a sentence: “You know it” leads to “You need not inquire”. */
const edgeWords = ({ against, from, to, words }: SceneEdge, textOf: (id: string) => string): string =>
  words ?? `${asQuote(textOf(from))} ${against === true ? "argues against" : "leads to"} ${asQuote(textOf(to))}`

/** Parts and what they lead to, for the `Graph` primitive. An edge to a part that isn't there is left out. */
export const partsGraph = (
  label: string,
  parts: ReadonlyArray<Pick<ScenePart, "id" | "text">>,
  edges: ReadonlyArray<SceneEdge>
): GraphOptions => {
  const texts = new Map(parts.map(({ id, text }) => [id, text]))
  return {
    label,
    nodes: parts.map(({ id }) => id),
    edges: edges
      .filter(({ from, to }) => texts.has(from) && texts.has(to))
      .map((edge) => ({
        from: edge.from,
        to: edge.to,
        words: edgeWords(edge, (id) => texts.get(id) ?? id),
        signal: edge.signal,
        ...(edge.against === undefined ? {} : { against: edge.against })
      }))
  }
}

/** Parts on the stage with the edges between them, and how each is drawn. */
export interface StageGraph<M> {
  /** Unique in the component that draws it. */
  readonly key: string
  readonly graph: GraphOptions
  readonly parts: ReadonlyMap<string, StagePart<M>>
}

export const stageGraph = <M>(
  label: string,
  parts: ReadonlyArray<ScenePart>,
  edges: ReadonlyArray<SceneEdge>,
  { key, ...stage }: StageContext<M> & { readonly key: string }
): StageGraph<M> => {
  const view = stageView(key, stage, [...parts, ...edges])
  return {
    key,
    graph: partsGraph(label, parts, edges),
    parts: new Map(parts.map((part) => [part.id, view.part(part)]))
  }
}

/** Each part leading to the one after it. */
export const chainEdges = (
  ids: ReadonlyArray<string>,
  known: ReadonlyArray<SceneEdge> = []
): ReadonlyArray<SceneEdge> =>
  ids.slice(1).map((to, i) => {
    const edge = { from: ids[i] ?? to, to }
    return known.find((other) => edgeId(other) === edgeId(edge)) ?? edge
  })
