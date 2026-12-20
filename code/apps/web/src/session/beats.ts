/** A beat as the server keeps it, as the beat `@tutor/ui` draws, with the learner's own nodes on its map. */
import { DateTime } from "effect"
import type { Caption, OwnNode, StageAsk, StageBeat, StageScene } from "@tutor/domain/beat"
import type { CourseStage } from "@tutor/core/ports/StageStore"
import type { Beat, BeatPhrase, Cue, Scene, ScenePart } from "@tutor/ui/session-stage/logic"

/** What's on the stage: the beat, and the nodes the learner has put on it themselves. */
export interface OnStage {
  /** The beat as the server keeps it. None for what only this page has, from a turn of our own tutor's. */
  readonly source: StageBeat | undefined
  readonly title: string
  readonly beat: Beat
  /** When the tutor put it there. */
  readonly at: DateTime.DateTime | null
  /** The learner's own nodes that this scene shows. */
  readonly ownNodes: ReadonlyArray<OwnNode>
  /** How many words it takes to say, question and all. */
  readonly words: number
}
/** One that the server keeps. */
export interface StoredOnStage extends OnStage {
  readonly source: StageBeat
}

type Says = Beat["says"]

/** A sentence cut where its marks start and end. A phrase is marked where it first comes after the one before it. */
const phrasesOf = ({ marks = [], text }: Caption): Says => {
  const next = marks
    .map((mark) => ({ ...mark, at: text.indexOf(mark.phrase) }))
    .filter(({ at }) => at !== -1)
    .sort((a, b) => a.at - b.at)[0]
  if (next === undefined) return text === "" ? [] : [text]
  const { at, phrase, signal } = next
  const rest = { text: text.slice(at + phrase.length), marks: marks.filter((mark) => mark.phrase !== phrase) }
  return [...(at === 0 ? [] : [text.slice(0, at)]), { text: phrase, signal }, ...phrasesOf(rest)]
}

/** Whole sentences, one after the other. */
const saysOf = (captions: ReadonlyArray<Caption>): Says =>
  captions.flatMap((caption, i): ReadonlyArray<BeatPhrase> => [...(i === 0 ? [] : [" "]), ...phrasesOf(caption)])

const askOf = (ask: typeof StageAsk.Type): NonNullable<Beat["ask"]> => {
  const says = phrasesOf(ask.says)
  if (ask._tag !== "Choice") return { _tag: ask._tag, says }
  const [first, ...rest] = ask.choices
  // The schema asks for two choices at least, so there's always a first.
  return first === undefined ? { _tag: "Words", says } : { _tag: "Choice", says, choices: [first, ...rest] }
}

export const wordsIn = (text: string) => text.match(/\S+/gu)?.length ?? 0

const ownPart = ({ nodeId, text }: OwnNode): ScenePart => ({ id: nodeId, text, madeBy: "learner" })

/** The ids a learner's own node can sit under, in the two scenes that are maps. */
const placesIn = (scene: StageScene): ReadonlyArray<string> => {
  switch (scene._tag) {
    case "ArgumentMap":
      return [...scene.premises, scene.conclusion].map(({ id }) => id)
    case "Diagram":
      return scene.nodes.map(({ id }) => id)
    default:
      return []
  }
}

const sceneOf = (scene: StageScene, own: ReadonlyArray<OwnNode>): Scene => {
  switch (scene._tag) {
    case "ArgumentMap": {
      const additions = [...(scene.additions ?? []), ...own.map((node) => ({ under: node.under, part: ownPart(node) }))]
      return additions.length === 0 ? scene : { ...scene, additions }
    }
    case "Diagram": {
      const { edges, label, nodes, outline, signals } = scene
      return {
        _tag: "Diagram",
        label,
        signals,
        nodes: [...nodes, ...own.map(ownPart)],
        edges: [...edges, ...own.map(({ nodeId, under }) => ({ from: under, to: nodeId }))],
        outline: [...outline, ...own.map(({ text }) => ({ text: `You added: ${text}`, depth: 0 }))]
      }
    }
    case "ArtifactBlocks":
      return {
        ...scene,
        blocks: scene.blocks.map((block) => (block._tag === "Prose" ? { ...block, says: saysOf(block.says) } : block))
      }
    case "Passage":
      return { _tag: "Passage", label: scene.label, ref: scene.source }
    default:
      return scene
  }
}

/**
 * What the tutor did to the beat once it was shown. It comes after the last word, so saying the beat again doesn't
 * give it away. The part to look at is lit like any other mark, unless it has one already.
 */
const laterCues = ({ focus, marks, scene }: StageBeat, word: number): ReadonlyArray<Cue> => {
  const marked = marks.map(({ part, signal }): Cue => ({ _tag: "Mark", word, part, signal }))
  const lit = focus === null || marks.some(({ part }) => part === focus) || hasSignal(scene, focus)
  return lit ? marked : [...marked, { _tag: "Mark", word, part: focus, signal: { state: "attention" } }]
}

const hasSignal = (scene: StageScene, id: string): boolean => {
  if (scene._tag === "Diagram") return scene.signals[id] !== undefined
  const line = scene._tag === "CodeWalk" ? scene.lines[Number(id) - scene.firstLine] : undefined
  return line?.signal !== undefined || partsOf(scene).some((part) => part.id === id && part.signal !== undefined)
}

/** The beat at this place in the session, as it was before the next one came. */
export const onStage = ({ beats, ownNodes }: CourseStage, index: number): StoredOnStage | undefined => {
  const source = beats[index]
  if (source === undefined) return undefined
  const { ask, beatId, captions, createdAt, cues = [], scene, skillId, title } = source
  const next = beats[index + 1]
  const places = placesIn(scene)
  const own = ownNodes.filter(
    (node) =>
      node.skillId === skillId &&
      places.includes(node.under) &&
      !places.includes(node.nodeId) &&
      (next === undefined || DateTime.isLessThan(node.createdAt, next.createdAt))
  )
  const said = captions.reduce((sum, { text }) => sum + wordsIn(text), 0)
  return {
    source,
    title,
    at: createdAt,
    ownNodes: own,
    words: said + (ask === null ? 0 : wordsIn(ask.says.text)),
    beat: {
      id: beatId,
      says: saysOf(captions),
      scene: sceneOf(scene, own),
      cues: [...cues, ...laterCues(source, said)],
      ...(ask === null ? {} : { ask: askOf(ask) })
    }
  }
}

/** What a part is called in the answer bar and in a menu: its short name, or its words. */
export const nameOf = ({ beat: { scene } }: OnStage, id: string): string => {
  const part = partsOf(scene).find((each) => each.id === id)
  if (part !== undefined) return part.name ?? part.text
  return scene._tag === "CodeWalk" ? `Line ${id}` : id
}

/** Everything in the scene that someone put there in words, so it has a maker and maybe a reason. */
export const partsOf = (scene: StageScene | Scene): ReadonlyArray<ScenePart> => {
  switch (scene._tag) {
    case "ArgumentMap":
      return [...scene.premises, scene.conclusion, ...(scene.additions ?? []).map(({ part }) => part)]
    case "Timeline":
      return scene.points
    case "CodeWalk":
      return scene.note === undefined ? [] : [scene.note.part]
    case "Diagram":
      return scene.nodes
    case "ArtifactBlocks":
      return scene.blocks.flatMap((block) => (block._tag === "Graph" ? block.nodes : []))
    case "Passage":
      return []
  }
}
