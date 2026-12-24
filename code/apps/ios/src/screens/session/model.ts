/** What the session screen remembers, what can happen on it, and what it reads. */
import { Native } from "@effect/ui-native"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { CourseId, EventId, SessionHandle, SkillId } from "@tutor/domain"
import { BeatId } from "@tutor/domain/beat"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { freshSession, Levels, sessionMessage, sessionModel } from "@tutor/client/sessionModel"
import { type LiveCourse, SessionLive } from "@tutor/client/stage"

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
  /** The levels when the screen first heard of the course, for the summary at the end. */
  before: Schema.NullOr(Levels),
  /** A session was open while the screen was, so one with none now has ended. */
  open: Schema.Boolean,
  ran: Schema.NullOr(Ran),
  turn: Schema.NullOr(Turn),
  /** The learner's time, in the phone's zone. `null` until the first tick. */
  now: Schema.NullOr(Schema.DateTimeZoned)
})
export type SessionModel = typeof SessionModel.Type

export const freshModel: SessionModel = {
  ...freshSession,
  held: false,
  before: null,
  open: false,
  ran: null,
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
