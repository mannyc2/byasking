/** What the session screen remembers, what can happen on it, and what it reads. */
import { OpenTui } from "@effect/ui-opentui"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { Confidence, CourseId, EventId, Level, SessionHandle, SkillId } from "@tutor/domain"
import { BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { Beat } from "@tutor/ui/session-stage/logic"
import { SessionLive } from "../live.ts"
import { GetHistory } from "../queries.ts"
import { TurnEvent } from "../turn.ts"
import { SessionRun } from "./run.ts"

/** What the learner is about to send. Several of these can go together, and any one is enough. */
export const Draft = Schema.Struct({
  text: Schema.String,
  /** The part of the stage they pressed, or the block their choice is in. */
  picked: Schema.NullOr(NodeId),
  choice: Schema.NullOr(Schema.String),
  span: Schema.NullOr(Schema.Struct({ startRef: NodeId, endRef: NodeId })),
  sure: Schema.Union([Confidence, Schema.Literals(["asking", "skipped"])]),
  /** Their own node that these words take the place of. */
  replaces: Schema.NullOr(NodeId)
})
export type Draft = typeof Draft.Type

export const emptyDraft: Draft = { text: "", picked: null, choice: null, span: null, sure: "asking", replaces: null }

/**
 * One exchange with the tutor here. It holds everything its request needs from the start, since the session may move
 * while it runs and a changed request would be sent again.
 */
export const Turn = Schema.Struct({
  id: Schema.Int,
  sessionId: Schema.NullOr(SessionHandle),
  /** What the learner said. */
  said: Schema.String,
  /** The beat that was the latest then. A reply belongs to the stage until a newer one comes. */
  after: Schema.NullOr(Schema.String),
  reply: Schema.String,
  /** What it put on the stage. */
  beat: Schema.NullOr(Beat),
  /** The tool the tutor is waiting for. */
  tool: Schema.NullOr(Schema.String),
  state: Schema.Literals(["going", "done", "failed"])
})
export type Turn = typeof Turn.Type

/** What's open over the screen. One at a time. */
export const Panel = UiSchema.TaggedEnum({
  Steer: {},
  Source: { index: Schema.Int },
  Menu: { part: Schema.String },
  Why: { part: Schema.String },
  /** The course's sources, at what the beat cites. */
  Sources: {}
})
export type Panel = typeof Panel.Type

/** A level that moved while the screen was open. It's said in full once, and then in a line. */
const News = Schema.Struct({ skill: Schema.String, from: Level, to: Level, settled: Schema.Boolean })

export const SessionModel = Schema.Struct({
  /** The latest beat the screen has heard of. `null` while there's none. */
  beatId: Schema.NullOr(Schema.String),
  /** The earlier beat the learner went back to. `null` while they're at the latest. */
  viewing: Schema.NullOr(Schema.String),
  /** How many words of the latest beat are out. */
  revealed: Schema.Int,
  paused: Schema.Boolean,
  draft: Draft,
  sending: Schema.Boolean,
  /** The id of a try that failed, as long as the answer is still the same. */
  again: Schema.NullOr(EventId),
  /** Why the answer didn't go. */
  error: Schema.NullOr(Schema.String),
  /** Why something else didn't. */
  notice: Schema.NullOr(Schema.String),
  /** The answer is in, and the tutor hasn't said anything since. */
  answered: Schema.Boolean,
  slow: Schema.Boolean,
  /** What the learner made of the tutor's guess. */
  reading: Schema.NullOr(Schema.String),
  panel: Schema.NullOr(Panel),
  outline: Schema.Boolean,
  levels: Schema.Record(SkillId, Level),
  news: Schema.NullOr(News),
  /** The socket has opened once, so a screen without one has lost it. */
  reached: Schema.Boolean,
  /** The exchanges with the tutor here, oldest first. They last as long as the screen does. */
  talk: Schema.Array(Turn),
  /** What the screen saw of the session that's open, or that closed while it watched. */
  run: Schema.NullOr(SessionRun)
})
export type SessionModel = typeof SessionModel.Type

export const freshModel: SessionModel = {
  beatId: null,
  viewing: null,
  revealed: 0,
  paused: false,
  draft: emptyDraft,
  sending: false,
  again: null,
  error: null,
  notice: null,
  answered: false,
  slow: false,
  reading: null,
  panel: null,
  outline: false,
  levels: {},
  news: null,
  reached: false,
  talk: [],
  run: null
}

export const SessionMessage = UiSchema.TaggedEnum({
  /** The course or its stage was read again. */
  Heard: {},
  SaidWord: {},
  TookLong: {},
  /** Pauses the words, goes on with them, or says them again. */
  PressedPlay: {},
  ShowedAll: {},
  WentTo: { index: Schema.Int },
  Returned: {},
  PressedPart: { part: Schema.NullOr(Schema.String) },
  PressedUnit: { ref: Schema.String },
  PickedChoice: { block: Schema.NullOr(Schema.String), value: Schema.String },
  PickedSure: { sure: Draft.fields.sure },
  PressedAnswer: {},
  Typed: { text: Schema.String },
  ClearedPick: {},
  PressedSend: {},
  AnswerArrived: { beatId: BeatId, text: Schema.String },
  AnswerFailed: { eventId: EventId, status: Schema.Int },
  /** Starts a session with the tutor here. */
  PressedBegin: {},
  TurnMoved: { event: TurnEvent },
  /** Sends what the last turn said again. */
  PressedAgain: {},
  ChangedReading: { value: Schema.String },
  PickedAction: { part: Schema.String, action: Schema.Literals(["why", "not-meant", "edit", "passage", "remove"]) },
  Steered: { signal: SteerSignal },
  /** Something other than an answer went through, or didn't. */
  CallArrived: {},
  CallFailed: { doing: Schema.Literals(["steer", "remove"]) },
  Toggled: { panel: Panel, open: Schema.Boolean },
  ToggledOutline: { open: Schema.Boolean },
  PressedRetry: {},
  /** Leaves what a closed session came to, for the course as it is now. */
  PressedDone: {},
  /** Asks for the final check. */
  PressedFinal: {}
})
export type SessionMessage = typeof SessionMessage.Type

export const SessionDefinition = OpenTui.component({
  name: "SessionScreen",
  props: Schema.Struct({
    courseId: CourseId,
    now: Schema.DateTimeZoned,
    /** Words a minute on the text clock. */
    wpm: Schema.Finite,
    /** The learner asked for less motion, so each beat is there at once. */
    still: Schema.Boolean
  }),
  model: SessionModel,
  message: SessionMessage,
  queries: {
    live: {
      query: SessionLive,
      args: ({ props }) => ({ courseId: props.courseId }),
      onChange: (live) => (AsyncResult.isSuccess(live) ? SessionMessage.Heard() : undefined)
    },
    /** The learner's record, for where the course stands with its final check. */
    history: { query: GetHistory, args: () => ({}) }
  }
})
