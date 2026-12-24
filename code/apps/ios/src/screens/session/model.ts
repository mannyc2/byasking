/** What the session screen remembers, what can happen on it, and what it reads. */
import { Native } from "@effect/ui-native"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { CourseId, EventId, SessionHandle, SkillId } from "@tutor/domain"
import { BeatId } from "@tutor/domain/beat"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { freshSession, sessionMessage, sessionModel } from "@tutor/client/sessionModel"
import { SessionRun } from "@tutor/client/sessionRun"
import { SessionLive } from "@tutor/client/stage"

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

export const SessionModel = Schema.Struct({
  ...sessionModel,
  /** The answer waits in the outbox for the network. */
  held: Schema.Boolean,
  /** What the screen saw of the session that's open, or that closed while it watched. */
  run: Schema.NullOr(SessionRun),
  turn: Schema.NullOr(Turn),
  /** The learner's time, in the phone's zone. `null` until the first tick. */
  now: Schema.NullOr(Schema.DateTimeZoned)
})
export type SessionModel = typeof SessionModel.Type

export const freshModel: SessionModel = {
  ...freshSession,
  held: false,
  run: null,
  turn: null,
  now: null
}

export const SessionMessage = UiSchema.TaggedEnum({
  ...sessionMessage,
  Ticked: { now: Schema.DateTimeZoned },
  Stepped: { by: Schema.Literals([-1, 1]) },
  AnswerArrived: { sessionId: SessionHandle, beatId: BeatId, text: Schema.String, held: Schema.Boolean },
  AnswerFailed: { eventId: EventId, status: Schema.Int },
  /** A piece of the hosted tutor's reply to turn `turn`. */
  TurnHeard: { turn: Schema.Int, event: AgentStreamEvent },
  /** Back to the screen the session was opened from. The session goes on without the screen. */
  Closed: {}
})
export type SessionMessage = typeof SessionMessage.Type

export const SessionDefinition = Native.component({
  name: "SessionScreen",
  props: Schema.Struct({ courseId: CourseId, review: Schema.optional(SkillId) }),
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
