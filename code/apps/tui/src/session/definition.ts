/** What the session screen remembers, what can happen on it, and what it reads. */
import { OpenTui } from "@effect/ui-opentui"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { CourseId, EventId, SessionHandle, SkillId } from "@tutor/domain"
import { BeatId } from "@tutor/domain/beat"
import { Beat } from "@tutor/ui/session-stage/logic"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { SessionRun } from "@tutor/client/sessionRun"
import { freshSession, sessionMessage, sessionModel } from "@tutor/client/sessionModel"
import { GetHistory } from "@tutor/client/reads"
import { SessionLive } from "@tutor/client/stage"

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

export const SessionModel = Schema.Struct({
  ...sessionModel,
  // A beat the tutor here sent has a name of this app's own.
  beatId: Schema.NullOr(Schema.String),
  viewing: Schema.NullOr(Schema.String),
  /** The exchanges with the tutor here, oldest first. They last as long as the screen does. */
  talk: Schema.Array(Turn),
  /** What the screen saw of the session that's open, or that closed while it watched. */
  run: Schema.NullOr(SessionRun)
})
export type SessionModel = typeof SessionModel.Type

export const freshModel: SessionModel = { ...freshSession, talk: [], run: null }

export const SessionMessage = UiSchema.TaggedEnum({
  ...sessionMessage,
  ShowedAll: {},
  PressedAnswer: {},
  AnswerArrived: { sessionId: SessionHandle, beatId: BeatId, text: Schema.String },
  AnswerFailed: { eventId: EventId, status: Schema.Int },
  /** Starts a session with the tutor here. */
  PressedBegin: {},
  TurnMoved: { event: AgentStreamEvent },
  /** Sends what the last turn said again. */
  PressedAgain: {},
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
    /** The skill the learner came to review. */
    review: Schema.optional(SkillId),
    now: Schema.DateTimeZoned,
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
