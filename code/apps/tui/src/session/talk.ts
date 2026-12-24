/** The lesson with the tutor here: each exchange as it goes, and the beats of it that the stage doesn't keep. */
import type { Agent } from "@tutor/domain"
import type { Confidence } from "@tutor/domain"
import type { SteerSignal } from "@tutor/domain/beat"
import { MAX_MESSAGE } from "@tutor/core/capabilities/hosted"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import type { Beat } from "@tutor/ui/session-stage/logic"
import { pointedAt } from "@tutor/client/session"
import { type Draft, emptyDraft } from "@tutor/client/sessionModel"
import { diagramScene, type OnStage, onStage } from "@tutor/client/sessionStage"
import type { SessionModel, Turn } from "./definition.ts"
import { type LiveCourse } from "@tutor/client/stage"

/** The tutor here teaches when nobody else does, so the learner can talk to it. */
export const isHere = (agent: Agent | null) => agent === null || agent === "web" || agent === "hosted"

export const isGoing = ({ talk }: SessionModel) => talk.at(-1)?.state === "going"

/** A beat the tutor here sent with its turn. It isn't kept, so its answer goes into the next turn. */
const fromTurn = (beat: Beat, reply: string): OnStage => ({
  source: undefined,
  beat: beat.says.length > 0 || reply === "" ? beat : { ...beat, says: [reply] },
  title: beat.scene.label,
  // Its words came as they were said, so the text clock has none to let out.
  words: 0,
  ownNodes: [],
  at: null
})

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

/** The exchange after one more thing the tutor said or did. */
export const told = (turn: Turn, event: AgentStreamEvent): Turn => {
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
      return { ...turn, beat: { id: beatId(turn), says: [], cues: [], scene: diagramScene(event.diagram) } }
    case "SpendNotice":
      // The Plan tab shows how the month's budget stands, and `Failed` says so when it runs out.
      return turn
    case "Done":
      return { ...turn, tool: null, state: "done" }
    case "Failed":
      return { ...turn, tool: null, state: "failed" }
  }
}

const TOO_LONG = `That's more than ${MAX_MESSAGE} characters. Shorten it, then send it again.`

/** Says something to the tutor here. It starts a session if there's none. */
export const saying = (model: SessionModel, live: LiveCourse, words: string): Partial<SessionModel> => {
  const said = words.trim()
  if (said === "" || isGoing(model)) return {}
  if (said.length > MAX_MESSAGE) return { error: TOO_LONG }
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
export const chosen = ({ choice, picked }: Draft, { beat, source }: OnStage): string | undefined => {
  if (choice === null) return undefined
  const blocks = beat.scene._tag === "ArtifactBlocks" ? beat.scene.blocks : []
  const block = blocks.find(({ id }) => id === picked)
  const offered = [
    ...(beat.ask?._tag === "Choice" ? beat.ask.choices : []),
    ...(block?._tag === "Choice" ? block.choices : []),
    ...(source?.guess?.readings ?? []).map(({ value, words }) => ({ value, label: words }))
  ]
  return offered.find(({ value }) => value === choice)?.label ?? choice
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
