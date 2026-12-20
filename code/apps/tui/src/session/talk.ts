/** The lesson with the tutor here: each exchange as it goes, and the beats of it that the stage doesn't keep. */
import type { Agent } from "@tutor/domain"
import type { Confidence } from "@tutor/domain"
import type { SteerSignal } from "@tutor/domain/beat"
import type { DiagramBody } from "@tutor/diagram/types"
import type { Beat } from "@tutor/ui/session-stage/logic"
import type { LiveCourse } from "../live.ts"
import { MOST_WORDS, type TurnEvent } from "../turn.ts"
import { fromTurn, nameOf, type OnStage, onStage } from "./beats.ts"
import { type Draft, emptyDraft, type SessionModel, type Turn } from "./definition.ts"

/** The tutor here teaches when nobody else does, so the learner can talk to it. */
export const isHere = (agent: Agent | null) => agent === null || agent === "web" || agent === "hosted"

export const isGoing = ({ talk }: SessionModel) => talk.at(-1)?.state === "going"

interface Lesson {
  readonly ids: ReadonlyArray<string>
  readonly at: (index: number) => OnStage | undefined
}

/**
 * The beats to go through, oldest first: the session's, with each one the tutor here sent after the beat that was
 * the latest then. One whose session is gone stays before what came since.
 */
export const lessonOf = ({ talk }: SessionModel, { stage }: LiveCourse): Lesson => {
  const ids: Array<string> = stage.beats.map(({ beatId }) => beatId)
  let next = 0
  for (const { after, beat } of talk) {
    if (beat === null) continue
    const found = after === null ? -1 : ids.indexOf(after)
    const at = found === -1 ? next : found + 1
    ids.splice(at, 0, beat.id)
    next = at + 1
  }
  return {
    ids,
    at: (index) => {
      const turn = talk.find(({ beat }) => beat !== null && beat.id === ids[index])
      if (turn === undefined || turn.beat === null) {
        return onStage(
          stage,
          stage.beats.findIndex(({ beatId }) => beatId === ids[index])
        )
      }
      return fromTurn(turn.beat, turn.reply)
    }
  }
}

/** The last exchange, as long as nothing else has been shown since. Its words are the newest thing said. */
export const turnNow = ({ talk }: SessionModel, latest: string | null): Turn | undefined => {
  const last = talk.at(-1)
  return last !== undefined && (last.beat?.id ?? last.after) === latest ? last : undefined
}

const beatId = ({ id }: Turn) => `turn-${id}`

/** A diagram of any type. Only its words come with it, so it has no nodes to press. */
const pictured = (turn: Turn, { model, outline, signals = {}, title, type }: DiagramBody): Beat => ({
  id: beatId(turn),
  says: [],
  cues: [],
  scene: {
    _tag: "Diagram",
    label: title.trim() === "" ? "The tutor's diagram" : title,
    nodes: [],
    edges: [],
    outline,
    signals,
    diagramType: type,
    spec: { _tag: "Model", type, model }
  }
})

/** The exchange after one more thing the tutor said or did. */
export const told = (turn: Turn, event: TurnEvent): Turn => {
  switch (event._tag) {
    case "TextDelta":
      return { ...turn, reply: turn.reply + event.text, tool: null }
    case "ToolCall":
      // What it says after a tool is a new sentence, and nothing in the stream puts a space before it.
      return { ...turn, reply: /\S$/u.test(turn.reply) ? `${turn.reply} ` : turn.reply, tool: event.name }
    case "ToolResult":
      return { ...turn, tool: null }
    case "BeatReady":
      // A model names its beats, so two turns may use the same name.
      return { ...turn, beat: { ...event.beat, id: beatId(turn) } }
    case "DiagramReady":
      return { ...turn, beat: pictured(turn, event.diagram) }
    case "Done":
      return { ...turn, tool: null, state: "done" }
    case "Failed":
      return { ...turn, tool: null, state: "failed" }
  }
}

const TOO_LONG = `That's more than ${MOST_WORDS} characters. Shorten it, then send it again.`

/** Says something to the tutor here. It starts a session if there's none. */
export const saying = (model: SessionModel, live: LiveCourse, words: string): Partial<SessionModel> => {
  const said = words.trim()
  if (said === "" || isGoing(model)) return {}
  if (said.length > MOST_WORDS) return { error: TOO_LONG }
  const id = (model.talk.at(-1)?.id ?? 0) + 1
  const after = lessonOf(model, live).ids.at(-1) ?? null
  const { sessionId } = live.stage
  return {
    talk: [...model.talk, { id, sessionId, said, after, reply: "", beat: null, tool: null, state: "going" }],
    draft: emptyDraft,
    error: null,
    notice: null,
    slow: false,
    viewing: null,
    panel: null
  }
}

/** The last thing said, once more, in place of the try that failed. */
export const sayingAgain = (model: SessionModel, live: LiveCourse): Partial<SessionModel> => {
  const last = model.talk.at(-1)
  if (last === undefined || last.state !== "failed") return {}
  const { draft } = model
  return { ...saying({ ...model, talk: model.talk.slice(0, -1) }, live, last.said), draft }
}

/** The choice as the learner read it. */
export const chosen = ({ choice, picked }: Draft, { beat, guess }: OnStage): string | undefined => {
  if (choice === null) return undefined
  const blocks = beat.scene._tag === "ArtifactBlocks" ? beat.scene.blocks : []
  const block = blocks.find(({ id }) => id === picked)
  const offered = [
    ...(beat.ask?._tag === "Choice" ? beat.ask.choices : []),
    ...(block?._tag === "Choice" ? block.choices : []),
    ...(guess?.readings ?? []).map(({ value, words }) => ({ value, label: words }))
  ]
  return offered.find(({ value }) => value === choice)?.label ?? choice
}

/** The passages or the part the learner pressed, by name. */
export const pointedAt = ({ picked, span }: Draft, on: OnStage): string | undefined => {
  if (span !== null) return span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`
  return picked === null ? undefined : nameOf(on, picked)
}

const sureWords: Record<Confidence, string> = {
  low: "I'm guessing.",
  medium: "I'm fairly sure.",
  high: "I'm sure."
}

/** An answer for the tutor here, who reads words: what they chose or pressed, then what they wrote. */
export const inWords = (draft: Draft, on: OnStage): string => {
  const { sure, text } = draft
  return [
    chosen(draft, on) ?? pointedAt(draft, on) ?? "",
    text.trim(),
    sure === "asking" || sure === "skipped" ? "" : sureWords[sure]
  ]
    .filter((each) => each !== "")
    .join("\n")
}

export const steerWords: Record<SteerSignal, string> = {
  harder: "Give me something harder.",
  easier: "Give me something easier.",
  just_tell_me: "Just tell me the answer."
}

export const BEGIN = "Start a session with me on this course."

/** What the tutor is doing, for the tools that take a while. The rest go by without a word. */
export const toolWords = (name: string | null): string | undefined => {
  switch (name) {
    case "search_corpus":
    case "get_passage":
      return "Reading the course's texts"
    case "guide_diagram":
    case "check_diagram":
    case "show_diagram":
    case "patch_diagram":
      return "Drawing"
    case "show_beat":
    case "update_stage":
      return "Setting the stage"
    case "record_answer":
      return "Looking at your answer"
    case "start_session":
      return "Starting the session"
    default:
      return undefined
  }
}
