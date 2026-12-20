import { Context, type Effect, Schema } from "effect"
import { CourseId, SessionHandle, TurnId, type WriteRefused } from "@tutor/domain"
import { Instant } from "../views.ts"
import { ExternalSessionId } from "./JobRunner.ts"

/** What was said in one turn. It is kept as it was, for a job to read, and never shown as anything but data. */
export const TurnText = Schema.String.check(Schema.isMaxCodePoints(8000))

export const TranscriptTurn = Schema.Struct({
  turnId: TurnId,
  externalSessionId: ExternalSessionId,
  courseId: Schema.NullOr(CourseId),
  sessionId: Schema.NullOr(SessionHandle),
  role: Schema.Literals(["learner", "tutor"]),
  text: TurnText,
  /** The client that sent it, such as a Claude Code hook. */
  source: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
  occurredAt: Instant
})
export type TranscriptTurn = typeof TranscriptTurn.Type

/** One learner's raw conversations, kept apart from the events. */
export class TranscriptStore extends Context.Service<
  TranscriptStore,
  {
    /** Stores turns it hasn't seen, by externalSessionId and turnId, and answers how many were new. */
    readonly appendTurns: (turns: ReadonlyArray<TranscriptTurn>) => Effect.Effect<number, WriteRefused>
    /** A conversation's turns, oldest first. */
    readonly listTurns: (externalSessionId: string) => Effect.Effect<ReadonlyArray<TranscriptTurn>>
  }
>()("@tutor/core/ports/TranscriptStore") {}
