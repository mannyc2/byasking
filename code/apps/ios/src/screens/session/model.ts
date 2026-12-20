/** What the session screen remembers, what can happen on it, and what it reads. */
import { Native } from "@effect/ui-native"
import { Confidence, CourseId, EventId, Level, SkillId } from "@tutor/domain"
import { BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { TurnEvent } from "../../services/hostedTutor.ts"
import { type LiveCourse, SessionLive } from "../../services/live.ts"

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
 * What the session came to while the screen watched it: the server shows no beats once a session closes, so the
 * summary at the end is made from this.
 */
export const Ran = Schema.Struct({
  skills: Schema.Array(SkillId),
  /** Beats answered: each but the last one asked, and the last if its answer is in. */
  checks: Schema.Int,
  firstAt: Schema.DateTimeUtc,
  lastAt: Schema.DateTimeUtc
})
export type Ran = typeof Ran.Type

/** The session so far, from the beats the stage shows, or what was kept of them once it closed and shows none. */
export const ranOf = (ran: Ran | null, { beats, pendingAnswer }: LiveCourse["stage"]): Ran | null => {
  const first = beats[0]
  const last = beats.at(-1)
  if (first === undefined || last === undefined) return ran
  const asked = beats.slice(0, -1).filter(({ ask }) => ask !== null).length
  return {
    skills: [...new Set(beats.map(({ skillId }) => skillId))],
    checks: asked + (pendingAnswer === null ? 0 : 1),
    firstAt: first.createdAt,
    lastAt: last.createdAt
  }
}

/** What's open over the screen. One at a time. */
export const Panel = UiSchema.TaggedEnum({
  Steer: {},
  Source: { index: Schema.Int },
  Menu: { part: Schema.String },
  Why: { part: Schema.String }
})
export type Panel = typeof Panel.Type

/** A level that moved while the screen was open. It's said in full once, and then in a line. */
const News = Schema.Struct({ skill: Schema.String, from: Level, to: Level, settled: Schema.Boolean })

/** One turn with the hosted tutor, as it comes in. */
export const Turn = Schema.Struct({
  /** Counts up, so each turn's stream is its own. */
  id: Schema.Int,
  /** What the learner wrote. */
  asked: Schema.String,
  /** The tutor's reply so far. */
  reply: Schema.String,
  /** The tool it's using now, by name. */
  working: Schema.NullOr(Schema.String),
  state: Schema.Literals(["thinking", "done", "failed"]),
  /** Why it stopped, for the learner. */
  error: Schema.NullOr(Schema.String),
  /** The turn put a beat on the stage. */
  beat: Schema.Boolean
})
export type Turn = typeof Turn.Type

const Levels = Schema.Record(SkillId, Level)

export const SessionModel = Schema.Struct({
  /** The latest beat the screen has heard of. `null` while there's none. */
  beatId: Schema.NullOr(BeatId),
  /** The earlier beat the learner went back to. `null` while they're at the latest. */
  viewing: Schema.NullOr(BeatId),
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
  /** The answer waits in the outbox for the network. */
  held: Schema.Boolean,
  slow: Schema.Boolean,
  /** What the learner made of the tutor's guess. */
  reading: Schema.NullOr(Schema.String),
  panel: Schema.NullOr(Panel),
  outline: Schema.Boolean,
  levels: Levels,
  /** The levels when the screen first heard of the course, for the summary at the end. */
  before: Schema.NullOr(Levels),
  news: Schema.NullOr(News),
  /** The socket has opened once, so a screen without one has lost it. */
  reached: Schema.Boolean,
  /** A session was open while the screen was, so one with none now has ended. */
  open: Schema.Boolean,
  ran: Schema.NullOr(Ran),
  turn: Schema.NullOr(Turn),
  /** The learner's time, in the phone's zone. `null` until the first tick. */
  now: Schema.NullOr(Schema.DateTimeZoned)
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
  held: false,
  slow: false,
  reading: null,
  panel: null,
  outline: false,
  levels: {},
  before: null,
  news: null,
  reached: false,
  open: false,
  ran: null,
  turn: null,
  now: null
}

/** What a part's own menu can do. */
export const PartAction = Schema.Literals(["why", "not-meant", "edit", "passage", "remove"])

export const SessionMessage = UiSchema.TaggedEnum({
  /** The course or its stage was read again. */
  Heard: {},
  SaidWord: {},
  TookLong: {},
  Ticked: { now: Schema.DateTimeZoned },
  /** Pauses the words, goes on with them, or says them again. */
  PressedPlay: {},
  WentTo: { index: Schema.Int },
  Stepped: { by: Schema.Literals([-1, 1]) },
  Returned: {},
  PressedPart: { part: Schema.NullOr(Schema.String) },
  PressedUnit: { ref: Schema.String },
  PickedChoice: { block: Schema.NullOr(Schema.String), value: Schema.String },
  PickedSure: { sure: Draft.fields.sure },
  Typed: { text: Schema.String },
  ClearedPick: {},
  PressedSend: {},
  AnswerArrived: { beatId: BeatId, text: Schema.String, held: Schema.Boolean },
  AnswerFailed: { eventId: EventId, status: Schema.Int },
  ChangedReading: { value: Schema.String },
  PickedAction: { part: Schema.String, action: PartAction },
  Steered: { signal: SteerSignal },
  /** Something other than an answer went through, or didn't. */
  CallArrived: {},
  CallFailed: { doing: Schema.Literals(["steer", "remove"]) },
  Toggled: { panel: Panel, open: Schema.Boolean },
  ToggledOutline: { open: Schema.Boolean },
  /** A piece of the hosted tutor's reply to turn `turn`. */
  TurnHeard: { turn: Schema.Int, event: TurnEvent },
  /** Back to the screen the session was opened from. The session goes on without the screen. */
  Closed: {}
})
export type SessionMessage = typeof SessionMessage.Type

export const SessionDefinition = Native.component({
  name: "SessionScreen",
  props: Schema.Struct({ courseId: CourseId }),
  model: SessionModel,
  message: SessionMessage,
  queries: {
    live: {
      query: SessionLive,
      args: ({ props }) => ({ courseId: props.courseId }),
      onChange: (live) => (AsyncResult.isSuccess(live) ? SessionMessage.Heard() : undefined)
    }
  }
})
