/** Where a beat is, given how many of its words are out: the scene as it stands, and the captions under it. */
import type { Signal } from "@tutor/design-system/options"
import { type CaptionOptions, captionText } from "../caption/caption.logic.ts"
import { type Beat, edgeId, type Scene, type SceneEdge } from "./beat.logic.ts"

/** The cues that have happened, as what each part looks like by now. */
const changesAt = (cues: Beat["cues"], revealed: number) => {
  const signals = new Map<string, Signal | null>()
  const hidden = new Set<string>()
  for (const { _tag, part } of cues) if (_tag === "Show") hidden.add(part)
  const past = cues.filter(({ word }) => word <= revealed).sort((a, b) => a.word - b.word)
  for (const cue of past) {
    if (cue._tag === "Show") hidden.delete(cue.part)
    else signals.set(cue.part, cue.signal)
  }
  return { signals, hidden }
}

/** The scene once `revealed` words are out. */
export const sceneAt = ({ cues, scene }: Pick<Beat, "cues" | "scene">, revealed = Infinity): Scene => {
  const { hidden, signals } = changesAt(cues, revealed)
  const isThere = ({ id }: { readonly id: string }) => !hidden.has(id)
  const marked = <P extends { readonly signal?: Signal | undefined }>(id: string, part: P): P => {
    const signal = signals.get(id)
    return signal === undefined ? part : { ...part, signal: signal ?? undefined }
  }
  const parts = <P extends { readonly id: string; readonly signal?: Signal | undefined }>(all: ReadonlyArray<P>) =>
    all.filter(isThere).map((part) => marked(part.id, part))
  const joined = <E extends Pick<SceneEdge, "from" | "to">>(all: ReadonlyArray<E>) =>
    all.filter(({ from, to }) => !hidden.has(from) && !hidden.has(to))
  const edges = (all: ReadonlyArray<SceneEdge>) => joined(all).map((edge) => marked(edgeId(edge), edge))

  switch (scene._tag) {
    case "ArgumentMap":
      return {
        ...scene,
        premises: parts(scene.premises),
        conclusion: marked(scene.conclusion.id, scene.conclusion),
        ...(scene.edges === undefined ? {} : { edges: edges(scene.edges) }),
        ...(scene.additions === undefined
          ? {}
          : {
              additions: scene.additions
                .filter(({ part }) => isThere(part))
                .map(({ part, under }) => ({ under, part: marked(part.id, part) }))
            })
      }
    case "Timeline":
      return { ...scene, points: parts(scene.points) }
    case "CodeWalk":
      return { ...scene, lines: scene.lines.map((line, i) => marked(String(scene.firstLine + i), line)) }
    case "Diagram": {
      const changed = [...signals].flatMap(([id, signal]) => (signal === null ? [] : [[id, signal] as const]))
      const kept = Object.entries(scene.signals).filter(([id]) => !signals.has(id))
      return {
        ...scene,
        nodes: scene.nodes.filter(isThere),
        edges: joined(scene.edges),
        signals: Object.fromEntries([...kept, ...changed])
      }
    }
    case "ArtifactBlocks":
      return {
        ...scene,
        blocks: scene.blocks
          .filter(isThere)
          .map((block) =>
            block._tag === "Graph" ? { ...block, nodes: parts(block.nodes), edges: edges(block.edges) } : block
          )
      }
    case "Passage":
      return scene
  }
}

const wordsIn = (says: CaptionOptions["says"]) => captionText({ says }).match(/\S+/g)?.length ?? 0

/** The tutor's words, then the question, which starts once everything before it is out. */
export const beatCaptions = (
  { ask, says }: Pick<Beat, "says" | "ask">,
  { earlier = false, revealed = Infinity }: { readonly revealed?: number | undefined; readonly earlier?: boolean } = {}
): ReadonlyArray<CaptionOptions> => {
  const before = wordsIn(says)
  const said: CaptionOptions = { says, voice: earlier ? "earlier" : "said", revealed }
  if (ask === undefined || revealed < before) return [said]
  const asked: CaptionOptions = { says: ask.says, voice: earlier ? "earlier" : "ask", revealed: revealed - before }
  return before === 0 ? [asked] : [said, asked]
}
