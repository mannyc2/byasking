/** What the session page remembers, what can happen on it, and what it reads. */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AsyncResult } from "effect/reactivity"
import { CourseId, EventId, SessionHandle, SkillId } from "@tutor/domain"
import { BeatId } from "@tutor/domain/beat"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { DrawBoard } from "./Board.ts"
import { Hosted, nothingYet, settled, Teacher } from "./hosted.ts"
import { boardSpec } from "./showing.ts"
import { GetAgents, GetPlan } from "@tutor/client/reads"
import { freshSession, sessionMessage, sessionModel } from "@tutor/client/sessionModel"
import { SessionLive } from "@tutor/client/stage"

/** The side panel's tabs: the beats so far, and what the one on the stage quotes. */
export const InspectorTab = Schema.Literals(["beats", "source"])
export type InspectorTab = typeof InspectorTab.Type

/** What the tutor's guess goes by in a menu or a panel, since it has no part of its own on the stage. */
export const GUESS = "tutor's guess"

export const SessionModel = Schema.Struct({
  ...sessionModel,
  /** Who the learner picked. `null` until they do, and then it's an agent if they have one. */
  teacher: Schema.NullOr(Teacher),
  hosted: Hosted,
  /** The diagram is on a live board, to zoom and move. */
  exploring: Schema.Boolean,
  /** The keyboard is on one of the page's own controls, which needs the space bar itself. */
  onControl: Schema.Boolean,
  wide: Schema.Boolean,
  /** The panel beside the stage on a wide window, with the beats so far and the stage's sources. Shut at first. */
  inspector: Schema.Boolean,
  inspectorTab: InspectorTab,
  /** The learner's time, in this browser's zone. `null` until the first tick. */
  now: Schema.NullOr(Schema.DateTimeZoned)
})
export type SessionModel = typeof SessionModel.Type

export const freshModel: SessionModel = {
  ...freshSession,
  teacher: null,
  hosted: nothingYet,
  exploring: false,
  onControl: false,
  wide: true,
  inspector: false,
  inspectorTab: "beats",
  now: null
}

export const SessionMessage = UiSchema.TaggedEnum({
  ...sessionMessage,
  HeardAgents: {},
  Ticked: { now: Schema.DateTimeZoned },
  Resized: { wide: Schema.Boolean },
  MovedFocus: { onControl: Schema.Boolean },
  Stepped: { by: Schema.Literals([-1, 1]) },
  /** `next` is what our own tutor is told once the answer is in. `null` when an agent of the learner's reads it. */
  AnswerArrived: {
    sessionId: SessionHandle,
    beatId: BeatId,
    text: Schema.String,
    next: Schema.NullOr(Schema.String)
  },
  AnswerFailed: { eventId: EventId, status: Schema.Int, next: Schema.NullOr(Schema.String) },
  ToggledBoard: { open: Schema.Boolean },
  ToggledInspector: { open: Schema.Boolean },
  PickedInspectorTab: { tab: InspectorTab },
  MovedPart: { words: Schema.String },
  PickedTeacher: { teacher: Teacher },
  /** Starts a lesson with our own tutor without saying what it's to be about. */
  StartedLesson: {},
  TurnTold: { event: AgentStreamEvent },
  TurnLost: { status: Schema.Int },
  StoppedTurn: {},
  /** Sends what the last turn was sent again, after one that failed or was lost. */
  SentAgain: {},
  ClosedSpend: {}
})
export type SessionMessage = typeof SessionMessage.Type

/**
 * What Back and a reload bring back. A request the page left behind isn't running any more: an answer on its way counts
 * as not sent, and a turn as lost, so both can be sent again.
 */
const kept = (model: SessionModel): SessionModel => ({
  ...model,
  // Asked for once. Coming back to the page doesn't ask again.
  opening: null,
  sending: false,
  panel: null,
  exploring: false,
  hosted: settled(model.hosted)
})

export const SessionDefinition = Html.component({
  name: "SessionPage",
  props: Schema.Struct({ courseId: CourseId, review: Schema.optional(SkillId) }),
  model: SessionModel,
  message: SessionMessage,
  restore: kept,
  queries: {
    live: {
      query: SessionLive,
      args: ({ props }) => ({ courseId: props.courseId }),
      onChange: (live) => (AsyncResult.isSuccess(live) ? SessionMessage.Heard() : undefined)
    },
    agents: {
      query: GetAgents,
      args: () => ({}),
      onChange: (agents) => (AsyncResult.isSuccess(agents) ? SessionMessage.HeardAgents() : undefined)
    },
    /** Who pays for our own tutor, so the page never offers a lesson that would be refused. */
    plan: { query: GetPlan, args: () => ({}) },
    board: {
      query: DrawBoard,
      args: ({ model, queries }) => boardSpec(model, queries.live),
      // Drawn again in a few milliseconds, so it isn't worth a place in the browser's history.
      restore: false
    }
  }
})
