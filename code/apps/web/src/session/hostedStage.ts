/** A turn of our own tutor's as the stage shows it: its words as they come, over the last picture there is. */
import { DateTime } from "effect"
import { type Beat, sceneAt } from "@tutor/ui/session-stage/logic"
import { diagramScene, type OnStage, onStage, paced, type Standing, wordsIn } from "@tutor/client/sessionStage"
import type { SessionModel } from "./definition.ts"
import type { HostedTurn, Picture } from "./hosted.ts"
import type { Showing } from "./showing.ts"
import { type LiveCourse } from "@tutor/client/stage"

/** What the learner asked, on the stage until there's a picture. They only pressed a review, so that shows its skill. */
const asked = ({ reviews, said }: HostedTurn): Beat["scene"] =>
  reviews === null
    ? {
        _tag: "ArtifactBlocks",
        label: "What you asked",
        blocks: [{ _tag: "Quote", id: "asked", text: said, from: "You" }]
      }
    : {
        _tag: "ArtifactBlocks",
        label: "What you're reviewing",
        blocks: [{ _tag: "Prose", id: "asked", says: [reviews] }]
      }

/** The skill being reviewed names the lesson, until a picture of the tutor's has a name of its own. */
const lessonName = (turns: ReadonlyArray<HostedTurn>, index: number, { course }: LiveCourse): string =>
  turns.slice(0, index + 1).findLast(({ reviews }) => reviews !== null)?.reviews ?? course.title

/** A turn's own picture as a beat, with the stored one's extras while the live stage still has it. */
const pictured = (picture: Picture, index: number, title: string, { stage }: LiveCourse): Omit<OnStage, "at"> => {
  const plain = { source: undefined, title, ownNodes: [], words: 0 }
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
  const name = lessonName(turns, index, live)
  const found = carriedTo(turns, index)
  if (found === undefined) {
    return { ...speaking, title: name, beat: { id: `turn-${index}`, says, scene: asked(turn), cues: [] } }
  }
  const on = pictured(found.picture, found.at, name, live)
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
  return {
    live,
    agent: "hosted",
    index,
    count: turns.length,
    on,
    standing,
    wait: turn.end?._tag === "Lost" ? "lost" : model.slow ? "slow" : "waiting",
    streaming,
    ...paced(model, on, standing, !streaming)
  }
}
