/**
 * What's on the stage, in one shape for both ways a beat gets there: kept on the server by the learner's agent, or
 * sent with a turn of the tutor here.
 */
import { DateTime } from "effect"
import type { SessionHandle } from "@tutor/domain"
import type { BeatId, Caption, OwnNode, StageAsk, StageBeat, StageScene } from "@tutor/domain/beat"
import type { CourseStage } from "@tutor/core/ports/StageStore"
import type { PassagePhrase } from "@tutor/ui/corpus/logic"
import type { Beat, BeatPhrase, Cue, Scene, ScenePart } from "@tutor/ui/session-stage/logic"

type Says = Beat["says"]
type Passage = Extract<StageScene, { readonly _tag: "Passage" }>

export interface OnStage {
  readonly beat: Beat
  readonly title: string
  /** How many words the text clock has to let out, question and all. None, for words that came as they were said. */
  readonly words: number
  /** Everything in the scene that someone put there in words, so it has a maker and maybe a reason. */
  readonly parts: ReadonlyArray<ScenePart>
  /** The learner's own nodes that this scene shows. */
  readonly ownNodes: ReadonlyArray<OwnNode>
  /** The question's choices, each with what it says under its name. The beat itself has only their names. */
  readonly choices: Extract<typeof StageAsk.Type, { readonly _tag: "Choice" }>["choices"] | undefined
  readonly citations: StageBeat["citations"]
  readonly guess: StageBeat["guess"]
  /** When it was shown. */
  readonly at: DateTime.Utc | undefined
  /** A passage's words, which the scene itself only names. */
  readonly passage: (Omit<Passage, "_tag" | "phrases"> & { readonly phrases: ReadonlyArray<PassagePhrase> }) | undefined
  /** Where its answer goes: to the session it's kept in, or into the next turn. */
  readonly session: { readonly sessionId: SessionHandle; readonly beatId: BeatId } | undefined
}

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

const wordsIn = (text: string) => text.match(/\S+/gu)?.length ?? 0

const ownPart = ({ nodeId, text }: OwnNode): ScenePart => ({ id: nodeId, text, madeBy: "learner" })

/** The ids a learner's own node can sit under, in the two scenes that are maps. */
const placesIn = (scene: StageScene): ReadonlyArray<string> => {
  if (scene._tag === "ArgumentMap") return [...scene.premises, scene.conclusion].map(({ id }) => id)
  return scene._tag === "Diagram" ? scene.nodes.map(({ id }) => id) : []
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

const partsOf = (scene: Scene): ReadonlyArray<ScenePart> => {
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

const hasSignal = (scene: StageScene, id: string): boolean => {
  if (scene._tag === "Diagram") return scene.signals[id] !== undefined
  const line = scene._tag === "CodeWalk" ? scene.lines[Number(id) - scene.firstLine] : undefined
  return (
    line?.signal !== undefined ||
    partsOf(sceneOf(scene, [])).some((part) => part.id === id && part.signal !== undefined)
  )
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

/** The tutor's marks on a whole unit come after the phrases the scene was shown with. */
const passageOf = ({ marks, scene }: StageBeat): OnStage["passage"] => {
  if (scene._tag !== "Passage") return undefined
  const { label, phrases = [], source, units } = scene
  const marked = marks.flatMap(({ part, signal }) => {
    const unit = units.find(({ ref }) => ref === part)
    return unit === undefined || signal === null ? [] : [{ ref: unit.ref, words: unit.text, signal }]
  })
  return { label, source, units, phrases: [...phrases, ...marked] }
}

/** The beat at this place in the session, as it was before the next one came. */
export const onStage = ({ beats, ownNodes }: CourseStage, index: number): OnStage | undefined => {
  const source = beats[index]
  if (source === undefined) return undefined
  const { ask, beatId, captions, cues = [], sessionId, skillId } = source
  const next = beats[index + 1]
  const places = placesIn(source.scene)
  const own = ownNodes.filter(
    (node) =>
      node.skillId === skillId &&
      places.includes(node.under) &&
      !places.includes(node.nodeId) &&
      (next === undefined || DateTime.isLessThan(node.createdAt, next.createdAt))
  )
  const said = captions.reduce((sum, { text }) => sum + wordsIn(text), 0)
  const scene = sceneOf(source.scene, own)
  return {
    title: source.title,
    words: said + (ask === null ? 0 : wordsIn(ask.says.text)),
    parts: partsOf(scene),
    ownNodes: own,
    choices: ask?._tag === "Choice" ? ask.choices : undefined,
    citations: source.citations,
    guess: source.guess,
    at: source.createdAt,
    passage: passageOf(source),
    session: { sessionId, beatId },
    beat: {
      id: beatId,
      says: saysOf(captions),
      scene,
      cues: [...cues, ...laterCues(source, said)],
      ...(ask === null ? {} : { ask: askOf(ask) })
    }
  }
}

/** A beat the tutor here sent with its turn. It isn't kept, so its answer goes into the next turn. */
export const fromTurn = (beat: Beat, reply: string): OnStage => ({
  beat: beat.says.length > 0 || reply === "" ? beat : { ...beat, says: [reply] },
  title: beat.scene.label,
  words: 0,
  parts: partsOf(beat.scene),
  ownNodes: [],
  choices: undefined,
  citations: [],
  guess: undefined,
  at: undefined,
  passage: undefined,
  session: undefined
})

/** What a part is called in the answer bar and in a menu: its short name, or its words. */
export const nameOf = ({ beat, ownNodes, parts }: OnStage, id: string): string => {
  const own = ownNodes.find(({ nodeId }) => nodeId === id)
  if (own !== undefined) return own.text
  const part = parts.find((each) => each.id === id)
  if (part !== undefined) return part.name ?? part.text
  return beat.scene._tag === "CodeWalk" ? `Line ${id}` : id
}
