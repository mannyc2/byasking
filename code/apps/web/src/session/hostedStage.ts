/** A turn of our own tutor's as the stage shows it: its words as they come, over the last picture there is. */
import { DateTime } from "effect"
import type { DiagramBody } from "@tutor/diagram/types"
import { type Beat, type DiagramModel, sceneAt } from "@tutor/ui/session-stage/logic"
import { type OnStage, onStage, wordsIn } from "./beats.ts"
import type { SessionModel } from "./definition.ts"
import type { HostedTurn, Picture } from "./hosted.ts"
import type { LiveCourse } from "./SessionLive.ts"
import type { Showing, Standing } from "./showing.ts"

/** A diagram of any type. Its parts are known once it's drawn, so it has no nodes of its own, only its words. */
const diagramScene = ({ model, outline, signals = {}, title, type }: DiagramBody): DiagramModel => ({
  _tag: "Diagram",
  label: title.trim() === "" ? "The tutor's diagram" : title,
  nodes: [],
  edges: [],
  outline,
  signals,
  diagramType: type,
  spec: { _tag: "Model", type, model }
})

/** What the learner asked, on the stage until there's a picture. */
const asked = ({ said }: HostedTurn): Beat["scene"] => ({
  _tag: "ArtifactBlocks",
  label: "What you asked",
  blocks: [{ _tag: "Quote", id: "asked", text: said, from: "You" }]
})

/** A turn's own picture as a beat, with the stored one's extras while the live stage still has it. */
const pictured = (picture: Picture, index: number, { course, stage }: LiveCourse): Omit<OnStage, "at"> => {
  const plain = { source: undefined, title: course.title, ownNodes: [], words: 0 }
  switch (picture._tag) {
    case "Drawn": {
      const { ask, says } = picture.beat
      const words = [...says, ...(ask?.says ?? [])].map((phrase) => (typeof phrase === "string" ? phrase : phrase.text))
      // A model names its beats, so two turns may use the same name.
      return { ...plain, beat: { ...picture.beat, id: `turn-${index}` }, words: wordsIn(words.join("")) }
    }
    case "Diagram":
      return { ...plain, beat: { id: picture.diagramId, says: [], scene: diagramScene(picture.diagram), cues: [] } }
    case "Stored": {
      const at = stage.beats.findIndex(({ beatId }) => beatId === picture.beatId)
      return onStage(stage, at) ?? { ...plain, beat: picture.beat, title: picture.title }
    }
  }
}

const carriedTo = (turns: ReadonlyArray<HostedTurn>, index: number) => {
  for (let at = index; at >= 0; at--) {
    const picture = turns[at]?.picture
    if (picture !== undefined && picture !== null) return { at, picture }
  }
  return undefined
}

/**
 * One turn on the stage. Its own picture comes with that picture's words and question. A beat the tutor showed says its
 * words after what the tutor had already said. With no picture of its own, the turn speaks over the last one before it.
 */
const turnOnStage = (turns: ReadonlyArray<HostedTurn>, index: number, live: LiveCourse): OnStage | undefined => {
  const turn = turns[index]
  if (turn === undefined) return undefined
  const at = turn.at === null ? null : DateTime.toUtc(turn.at)
  const said = turn.words.trim()
  const words = wordsIn(said)
  const says = said === "" ? [] : [said]
  const speaking = { source: undefined, ownNodes: [], words, at }
  const found = carriedTo(turns, index)
  if (found === undefined) {
    return { ...speaking, title: live.course.title, beat: { id: `turn-${index}`, says, scene: asked(turn), cues: [] } }
  }
  const on = pictured(found.picture, found.at, live)
  const { beat, title } = on
  if (found.at !== index) {
    return { ...speaking, title, beat: { id: beat.id, says, scene: sceneAt(beat), cues: [] } }
  }
  if (found.picture._tag === "Drawn") return { ...on, at }
  // Until the turn is over nobody knows what comes next, so only its words so far are said.
  if (turn.end === null) return { ...on, at, words, beat: { id: beat.id, says, scene: sceneAt(beat, 0), cues: [] } }
  return {
    ...on,
    at,
    words: words + on.words,
    beat: {
      ...beat,
      says: says.length === 0 || beat.says.length === 0 ? [...says, ...beat.says] : [...says, " ", ...beat.says],
      cues: beat.cues.map((cue) => ({ ...cue, word: cue.word + words }))
    }
  }
}

const standingOf = (model: SessionModel, { connected }: LiveCourse, turn: HostedTurn, { words }: OnStage): Standing => {
  if (model.hosted.viewing !== null) return "Replaying"
  if (turn.end === null) return turn.words.trim() === "" && turn.picture === null ? "AwaitingTutor" : "Playing"
  if (turn.end._tag === "Lost") return "AwaitingTutor"
  if (model.reached && !connected) return "Offline"
  if (model.revealed < words) return model.paused ? "Paused" : "Playing"
  return "AwaitingAnswer"
}

/** What our own tutor has on the stage. Nothing before its first turn. */
export const taught = (model: SessionModel, live: LiveCourse): Showing | undefined => {
  const { turns, viewing } = model.hosted
  const index = viewing ?? turns.length - 1
  const turn = turns[index]
  const on = turnOnStage(turns, index, live)
  if (turn === undefined || on === undefined) return undefined
  const standing = standingOf(model, live, turn, on)
  const streaming = viewing === null && turn.end === null
  const speaking = !streaming && (standing === "Playing" || standing === "Paused")
  const revealed = speaking && model.revealed < on.words ? model.revealed : undefined
  return {
    live,
    agent: "hosted",
    index,
    count: turns.length,
    on,
    standing,
    wait: turn.end?._tag === "Lost" ? "lost" : model.slow ? "slow" : "waiting",
    streaming,
    revealed,
    scene: sceneAt(on.beat, revealed)
  }
}
