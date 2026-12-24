/** What a scene holds, whichever kind it is: its parts, its edges, and every name used for one. */
import { Array as Arr } from "effect"
import * as Stage from "./beat.ts"

const lineId = (scene: { readonly firstLine: number }, i: number) => Stage.NodeId.make(String(scene.firstLine + i))

/** A name something uses for a part of the scene: who uses it, and the name. */
type Reference = readonly [by: string, id: string]

interface Index {
  /** Everything that has an id, in the order it reads. */
  readonly parts: ReadonlyArray<Pick<Stage.ScenePart, "id"> & Partial<Stage.ScenePart>>
  readonly edges: ReadonlyArray<Stage.SceneEdge>
  readonly refs: ReadonlyArray<Reference>
}

export const indexOf = (scene: Stage.StageScene): Index => {
  switch (scene._tag) {
    case "ArgumentMap": {
      const { additions = [], conclusion, edges = [], premises } = scene
      const parts = [...premises, conclusion, ...additions.map(({ part }) => part)]
      return { parts, edges, refs: additions.map(({ part, under }) => [`addition "${part.id}"`, under]) }
    }
    case "Timeline": {
      const ends = scene.range === undefined ? [] : [scene.range.from, scene.range.to]
      return { parts: scene.points, edges: [], refs: ends.map((id) => ["the range", id]) }
    }
    case "CodeWalk": {
      const { lines, note } = scene
      const parts = [...lines.map((_, i) => ({ id: lineId(scene, i) })), ...(note === undefined ? [] : [note.part])]
      return { parts, edges: [], refs: note?.line === undefined ? [] : [["the note", String(note.line)]] }
    }
    case "Diagram": {
      const { board, edges, nodes, signals } = scene
      const grouped = (board?.groups ?? []).flatMap((group) => group.nodes)
      const refs = [...Object.keys(signals), ...Object.keys(board?.shapes ?? {}), ...grouped]
      return { parts: nodes, edges, refs: refs.map((id) => ["a signal, shape or group", id]) }
    }
    case "ArtifactBlocks": {
      const graphs = scene.blocks.filter((block) => block._tag === "Graph")
      const parts = [...scene.blocks.map(({ id }) => ({ id })), ...graphs.flatMap(({ nodes }) => nodes)]
      return { parts, edges: graphs.flatMap(({ edges }) => edges), refs: [] }
    }
    case "Passage": {
      const refs = (scene.phrases ?? []).map(({ ref }): Reference => ["a phrase", ref])
      return { parts: scene.units.map(({ ref }) => ({ id: ref })), edges: [], refs }
    }
  }
}

/** The ids a press or an answer can name, in the order they read. */
export const pressable = (scene: Stage.StageScene): ReadonlyArray<Stage.NodeId> =>
  indexOf(scene).parts.map(({ id }) => id)

/** Every set the learner can choose one of: the question's, the guess's, and each block's under its id. */
export const choiceSets = ({ ask, guess, scene }: Pick<Stage.BeatDraft, "ask" | "guess" | "scene">) => {
  const blocks = scene._tag === "ArtifactBlocks" ? scene.blocks.filter((block) => block._tag === "Choice") : []
  const asked = ask?._tag === "Choice" ? ask.choices : []
  return [{ id: null, choices: asked }, { id: null, choices: guess?.readings ?? [] }, ...blocks].map(
    ({ choices, id }) => ({ block: id, values: choices.map(({ value }) => value) })
  )
}

const twice = (what: string, values: ReadonlyArray<string>) =>
  Arr.dedupe(values.filter((value, i) => values.indexOf(value) !== i)).map((value) => `${what} "${value}" comes twice`)

/** What keeps a beat from being drawn, as sentences a tutor can act on. */
export const problemsOf = (draft: Stage.BeatDraft): ReadonlyArray<string> => {
  const { captions, cues = [], guess, scene } = draft
  const { edges, parts, refs } = indexOf(scene)
  const ids = parts.map(({ id }): string => id)
  const edgeIds = edges.map(Stage.edgeId)
  const absent = (known: ReadonlyArray<string>, named: ReadonlyArray<Reference>) =>
    named.filter(([, id]) => !known.includes(id)).map(([by, id]) => `${by} names "${id}", which isn't in the scene`)
  const ends = edges.flatMap(({ from, to }) => [from, to]).map((id): Reference => ["an edge", id])
  const words = captions.flatMap(({ text }) => text.match(/\S+/gu) ?? []).length
  return [
    ...twice("id", ids),
    ...twice("edge", edgeIds),
    ...choiceSets(draft).flatMap(({ values }) => twice("choice", values)),
    ...absent(ids, ends),
    ...absent([...ids, ...edgeIds], [...refs, ...cues.map(({ part }): Reference => ["a cue", part])]),
    ...cues.filter(({ word }) => word > words).map(({ word }) => `a cue waits for word ${word} of ${words}`),
    ...parts
      .filter(({ madeBy, why }) => madeBy === "tutor" && why === undefined)
      .map(({ id }) => `"${id}" is the tutor's and has no why`),
    ...(guess === undefined ? [] : absent(ids, [["the guess", guess.under]])),
    ...(guess?.readings.every(({ value }) => value !== guess.value)
      ? [`the guess "${guess.value}" isn't one of its readings`]
      : [])
  ]
}
