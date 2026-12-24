/**
 * What's on a session's stage: a beat as the server keeps it, as the beat `@tutor/ui` draws, with the learner's own
 * nodes on its map; and what state the session is in while it's there.
 */
import { DateTime } from "effect"
import type { Caption, OwnNode, StageAsk, StageBeat, StageScene } from "@tutor/domain/beat"
import type { CourseStage } from "@tutor/core/ports/StageStore"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import type { Agent } from "@tutor/domain"
import type { PassagePhrase } from "@tutor/ui/corpus/logic"
import {
  type Beat,
  type BeatPhrase,
  type Cue,
  type DiagramModel,
  type Scene,
  sceneAt,
  type ScenePart,
  sessionStage,
  type SessionState
} from "@tutor/ui/session-stage/logic"
import type { LiveCourse } from "./stage.ts"

/** What's on the stage: the beat, and the nodes the learner has put on it themselves. */
export interface OnStage {
  /** The beat as the server keeps it. None for what only this app has, from a turn of our own tutor's. */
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

/** A diagram of any type. Its parts are known once it's drawn, so it has no nodes of its own, only its words. */
export const diagramScene = ({
  model,
  outline,
  signals = {},
  title,
  type
}: Extract<AgentStreamEvent, { readonly _tag: "DiagramReady" }>["diagram"]): DiagramModel => ({
  _tag: "Diagram",
  label: title.trim() === "" ? "The tutor's diagram" : title,
  nodes: [],
  edges: [],
  outline,
  signals,
  diagramType: type,
  spec: { _tag: "Model", type, model }
})

/** The passage on the stage. The tutor's marks on a whole unit come after the phrases the scene was shown with. */
export const passageOn = ({ source: beat }: OnStage) => {
  if (beat?.scene._tag !== "Passage") return undefined
  const { phrases = [], source, units } = beat.scene
  const marked = beat.marks.flatMap(({ part, signal }): ReadonlyArray<PassagePhrase> => {
    const unit = units.find(({ ref }) => ref === part)
    return unit === undefined || signal === null ? [] : [{ ref: unit.ref, words: unit.text, signal }]
  })
  return { source, units, phrases: [...phrases, ...marked] }
}

/** Where the session is, by the shell's own names, without what its buttons do. */
export type Standing = Exclude<SessionState<never>["_tag"], "Starting" | "Ended" | "LeasedElsewhere">

/** A beat on the stage, and how far its words have got. */
export interface Shown {
  readonly live: LiveCourse
  readonly agent: Agent
  /** Its place among the session's beats, from 0. */
  readonly index: number
  readonly count: number
  readonly on: OnStage
  readonly standing: Standing
  /** How many words are out. `undefined` once all of them are. */
  readonly revealed: number | undefined
  /** The scene with what the words have changed on it so far. */
  readonly scene: Scene
}

/** What a screen remembers of how the words go. */
interface Pace {
  /** The earlier beat the learner went back to. */
  readonly viewing: string | null
  readonly revealed: number
  readonly paused: boolean
  /** The socket has opened once, so a screen without one has lost it. */
  readonly reached: boolean
  /** The answer is in, and the tutor hasn't said anything since. */
  readonly answered: boolean
}

/** The state of a beat the server keeps. `thinking` is a turn of our own tutor's that's on its way. */
export const standingOf = (
  model: Pace,
  { connected, stage }: LiveCourse,
  { beat, source, words }: OnStage,
  thinking = false
): Standing => {
  if (model.viewing !== null) return "Replaying"
  if (model.reached && !connected) return "Offline"
  const sent = source !== undefined && stage.pendingAnswer?.beatId === source.beatId
  if (model.answered || thinking || sent) return "AwaitingTutor"
  if (model.revealed < words) return model.paused ? "Paused" : "Playing"
  // A beat with nothing to ask stays up as it was said, until the tutor goes on.
  return beat.ask === undefined ? "Playing" : "AwaitingAnswer"
}

/** The words that are out and the scene as they left it. `speaks` is false for words that come as they're said. */
export const paced = ({ revealed: out }: Pace, { beat, words }: OnStage, standing: Standing, speaks = true) => {
  const speaking = speaks && (standing === "Playing" || standing === "Paused")
  const revealed = speaking && out < words ? out : undefined
  return { revealed, scene: sceneAt(beat, revealed) }
}

/** The place of the beat that's shown: the one the learner went back to, or the latest. */
export const placeOf = (ids: ReadonlyArray<string>, viewing: string | null) => {
  const viewed = viewing === null ? -1 : ids.indexOf(viewing)
  return viewed === -1 ? ids.length - 1 : viewed
}

/** What the server's stage shows. Nothing, while the course's session hasn't shown anything yet or is over. */
export const watched = (
  model: Pace,
  live: LiveCourse,
  {
    nobody,
    thinking
  }: { /** Who a beat is by with nobody teaching any more. */ readonly nobody: Agent; readonly thinking?: boolean }
): (Shown & { readonly on: StoredOnStage }) | undefined => {
  const { course, stage } = live
  const index = placeOf(
    stage.beats.map(({ beatId }) => beatId),
    model.viewing
  )
  const on = onStage(stage, index)
  if (on === undefined) return undefined
  const standing = standingOf(model, live, on, thinking)
  const { revealed, scene } = paced(model, on, standing)
  return { live, agent: course.activeAgent ?? nobody, index, count: stage.beats.length, on, standing, revealed, scene }
}

/** What can be done on the stage, which the shell works out from the same state. */
export const stageOf = (standing: Standing) => {
  switch (standing) {
    case "AwaitingTutor":
      return sessionStage({ _tag: standing, wait: "waiting" })
    case "Paused":
      return sessionStage({ _tag: standing, onResume: undefined })
    case "Replaying":
      return sessionStage({ _tag: standing, onReturn: undefined })
    default:
      return sessionStage({ _tag: standing })
  }
}
