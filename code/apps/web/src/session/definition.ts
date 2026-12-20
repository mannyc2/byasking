/** What the session page remembers, what can happen on it, and what it reads. */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AsyncResult } from "effect/reactivity"
import { Confidence, CourseId, EventId, Level, SkillId } from "@tutor/domain"
import { BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { DrawBoard } from "./Board.ts"
import { boardSpec } from "./showing.ts"
import { SessionLive } from "./SessionLive.ts"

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

/** What's open over the page. One at a time. */
export const Panel = UiSchema.TaggedEnum({
  Steer: {},
  Source: { index: Schema.Int },
  Menu: { part: Schema.String },
  Why: { part: Schema.String }
})
export type Panel = typeof Panel.Type

/** A level that moved while the page was open. It's said in full once, and then in a line. */
const News = Schema.Struct({ skill: Schema.String, from: Level, to: Level, settled: Schema.Boolean })

export const SessionModel = Schema.Struct({
  /** The latest beat the page has heard of. `null` while there's none. */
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
  slow: Schema.Boolean,
  /** What the learner made of the tutor's guess. */
  reading: Schema.NullOr(Schema.String),
  panel: Schema.NullOr(Panel),
  outline: Schema.Boolean,
  levels: Schema.Record(SkillId, Level),
  news: Schema.NullOr(News),
  /** The socket has opened once, so a page without one has lost it. */
  reached: Schema.Boolean,
  /** The keyboard is on one of the page's own controls, which needs the space bar itself. */
  onControl: Schema.Boolean,
  wide: Schema.Boolean,
  /** The learner's time, in this browser's zone. `null` until the first tick. */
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
  slow: false,
  reading: null,
  panel: null,
  outline: false,
  levels: {},
  news: null,
  reached: false,
  onControl: false,
  wide: true,
  now: null
}

export const SessionMessage = UiSchema.TaggedEnum({
  /** The course or its stage was read again. */
  Heard: {},
  SaidWord: {},
  TookLong: {},
  Ticked: { now: Schema.DateTimeZoned },
  Resized: { wide: Schema.Boolean },
  MovedFocus: { onControl: Schema.Boolean },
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
  AnswerArrived: { beatId: BeatId, text: Schema.String },
  AnswerFailed: { eventId: EventId, status: Schema.Int },
  ChangedReading: { value: Schema.String },
  PickedAction: { part: Schema.String, action: Schema.Literals(["why", "not-meant", "edit", "passage", "remove"]) },
  Steered: { signal: SteerSignal },
  /** Something other than an answer went through, or didn't. */
  CallArrived: {},
  CallFailed: { doing: Schema.Literals(["steer", "remove"]) },
  Toggled: { panel: Panel, open: Schema.Boolean },
  ToggledOutline: { open: Schema.Boolean }
})
export type SessionMessage = typeof SessionMessage.Type

export const SessionDefinition = Html.component({
  name: "SessionPage",
  props: Schema.Struct({ courseId: CourseId }),
  model: SessionModel,
  message: SessionMessage,
  queries: {
    live: {
      query: SessionLive,
      args: ({ props }) => ({ courseId: props.courseId }),
      onChange: (live) => (AsyncResult.isSuccess(live) ? SessionMessage.Heard() : undefined)
    },
    board: {
      query: DrawBoard,
      args: ({ model, queries }) => boardSpec(model, queries.live),
      // Drawn again in a few milliseconds, so it isn't worth a place in the browser's history.
      restore: false
    }
  }
})
