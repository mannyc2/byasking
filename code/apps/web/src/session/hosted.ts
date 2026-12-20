/**
 * A lesson with our own tutor, as the page keeps it: what each turn has said and put on the stage so far. The thread
 * itself is the server's; this is only what the learner can look back through while the page is open.
 */
import { Schema } from "effect"
import type { CourseStage } from "@tutor/core/ports/StageStore"
import { DiagramBody } from "@tutor/diagram/types"
import { DiagramId } from "@tutor/domain"
import { BeatId } from "@tutor/domain/beat"
import { Beat } from "@tutor/ui/session-stage/logic"
import { SpendLevel, type TurnEvent } from "./agentStream.ts"
import { onStage } from "./beats.ts"

/** Who teaches on this page: an agent of the learner's, watched as it goes, or our own tutor. */
export const Teacher = Schema.Literals(["watch", "here"])
export type Teacher = typeof Teacher.Type

/** What a turn put on the stage. One thing at most, and the last one if it changed its mind. */
export const Picture = Schema.TaggedUnion({
  /** Drawn by the app for what the tutor said. */
  Drawn: { beat: Beat },
  Diagram: { diagramId: DiagramId, diagram: DiagramBody },
  /** A beat the tutor showed itself. The live stage has it while the session is open, and this is how it last was. */
  Stored: { beatId: BeatId, title: Schema.String, beat: Beat }
})
export type Picture = typeof Picture.Type

const Ending = Schema.TaggedUnion({
  Done: {},
  /** The learner stopped it. */
  Stopped: {},
  /** The connection went before the tutor was done. */
  Lost: {},
  Failed: { error: Schema.String, message: Schema.String }
})

export const HostedTurn = Schema.Struct({
  /** What the tutor was sent, to send again if it's lost. */
  said: Schema.String,
  /** The learner's own words in it. */
  typed: Schema.String,
  at: Schema.NullOr(Schema.DateTimeZoned),
  /** The live stage's latest beat as the turn began, so a newer one is known for this turn's. */
  before: Schema.NullOr(BeatId),
  words: Schema.String,
  /** The tool the tutor is waiting for. */
  tool: Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String })),
  picture: Schema.NullOr(Picture),
  /** It showed a beat, which the socket brings. */
  showed: Schema.Boolean,
  /** `null` while the turn goes on. */
  end: Schema.NullOr(Ending)
})
export type HostedTurn = typeof HostedTurn.Type

export const Spend = Schema.Struct({
  level: SpendLevel,
  percentUsed: Schema.Int,
  resetsAt: Schema.DateTimeUtcFromString,
  /** The learner put the notice away. It comes back only when the budget runs out altogether. */
  closed: Schema.Boolean
})
export type Spend = typeof Spend.Type

export const Hosted = Schema.Struct({
  /** Oldest first. */
  turns: Schema.Array(HostedTurn),
  /** The earlier turn the learner went back to, by its place. `null` while they're at the latest. */
  viewing: Schema.NullOr(Schema.Int),
  spend: Schema.NullOr(Spend),
  /** Why the last try never reached the tutor: this server has none, or the learner is signed out. */
  away: Schema.NullOr(Schema.Literals(["unavailable", "signed-out"]))
})
export type Hosted = typeof Hosted.Type

export const nothingYet: Hosted = { turns: [], viewing: null, spend: null, away: null }

export const isRunning = ({ turns }: Hosted): boolean => turns.at(-1)?.end === null

/** The last turn changed, and the ones before it as they were. */
const withLast = (hosted: Hosted, change: (turn: HostedTurn) => HostedTurn): Hosted => {
  const last = hosted.turns.at(-1)
  return last === undefined ? hosted : { ...hosted, turns: [...hosted.turns.slice(0, -1), change(last)] }
}

export const ended = (hosted: Hosted, end: typeof Ending.Type): Hosted =>
  withLast(hosted, (turn) => (turn.end === null ? { ...turn, tool: null, end } : turn))

const spendAfter = (
  before: Spend | null,
  { level, percentUsed, resetsAt }: Extract<TurnEvent, { readonly _tag: "SpendNotice" }>
): Spend => ({ level, percentUsed, resetsAt, closed: before !== null && before.closed && before.level === level })

/** The lesson after one more event of its running turn. */
export const told = (hosted: Hosted, event: TurnEvent): Hosted => {
  switch (event._tag) {
    case "TextDelta":
      return withLast(hosted, (turn) => ({ ...turn, words: turn.words + event.text }))
    case "ToolCall":
      // What it says after a tool is a new sentence, and nothing in the stream puts a space before it.
      return withLast(hosted, (turn) => ({
        ...turn,
        words: /\S$/u.test(turn.words) ? `${turn.words} ` : turn.words,
        tool: { id: event.id, name: event.name }
      }))
    case "ToolResult":
      return withLast(hosted, (turn) => ({
        ...turn,
        tool: turn.tool?.id === event.id ? null : turn.tool,
        showed: turn.showed || (event.ok && event.name === "show_beat")
      }))
    case "BeatReady":
      return withLast(hosted, (turn) => ({ ...turn, picture: { _tag: "Drawn", beat: event.beat } }))
    case "DiagramReady": {
      const { diagram, diagramId } = event
      return withLast(hosted, (turn) => ({ ...turn, picture: { _tag: "Diagram", diagramId, diagram } }))
    }
    case "SpendNotice":
      return { ...hosted, spend: spendAfter(hosted.spend, event) }
    case "Done":
      return ended(hosted, { _tag: "Done" })
    case "Failed":
      return ended(hosted, { _tag: "Failed", error: event.error, message: event.message })
  }
}

/**
 * The last turn with the beat it showed, once the live stage has it. The socket and the turn are two streams, so this
 * is asked after news from either.
 */
export const withStored = (hosted: Hosted, stage: CourseStage): Hosted =>
  withLast(hosted, (turn) => {
    const latest = stage.beats.length - 1
    const on = onStage(stage, latest)
    if (!turn.showed || on === undefined || on.source.beatId === turn.before) return turn
    const { beat, source, title } = on
    return { ...turn, picture: { _tag: "Stored", beatId: source.beatId, title, beat } }
  })

/** How many turns a page that's come back to still has. */
const KEPT = 20

/** What's worth keeping of a lesson as the learner leaves the page. The turn that was running stops with it. */
export const settled = (hosted: Hosted): Hosted => {
  const { turns, viewing } = ended(hosted, { _tag: "Lost" })
  return turns.length <= KEPT ? { ...hosted, turns, viewing } : { ...hosted, turns: turns.slice(-KEPT), viewing: null }
}

/** What the tutor is doing, for the tools that take a while. The rest go by without a word. */
export const toolWords = (name: string): string | undefined => {
  switch (name) {
    case "find_beats":
      return "Looking for a step that fits"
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

/** A server's message says what to do after "Fix:", for agents. A learner just reads the next sentence. */
export const inPlainWords = (message: string): string =>
  message.replace(/\s*Fix:\s*(\S)/gu, (_, first: string) => ` ${first.toUpperCase()}`)

/** A turn that failed for want of a key or a plan, which Settings can put right. */
export const needsKey = (error: string): boolean =>
  ["BudgetExhausted", "NotEntitled", "ByoKeyRejected", "ByoKeyProblem"].includes(error)
