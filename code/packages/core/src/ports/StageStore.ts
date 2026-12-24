import { Context, DateTime, Effect, Option, type Result, Schema } from "effect"
import {
  CourseId,
  EventId,
  type IdempotencyConflict,
  SessionClosed,
  SessionHandle,
  type UnknownSkill
} from "@tutor/domain"
import {
  AnswerContent,
  BeatId,
  type BeatNotCurrent,
  type BeatRejected,
  LearnerAnswer,
  NodeId,
  OwnNode,
  StageBeat,
  type StageFull,
  StageSteer,
  SteerSignal,
  type UnknownBeat,
  type UnknownNode
} from "@tutor/domain/beat"
import {
  decideRemoveOwnNode,
  decideShowBeat,
  decideSteerSession,
  decideSubmitAnswer,
  decideUpdateStage,
  type StageState
} from "@tutor/domain/deciders/stage"
import type { ShowBeat, StageUpdated, UpdateStage } from "../capabilities/stage.ts"

// What a page sends and reads. The calls only a tutor makes are in capabilities/stage.ts, with their contracts.

export const SubmitAnswer = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  beatId: BeatId,
  ...AnswerContent.fields
})
export type SubmitAnswer = typeof SubmitAnswer.Type

export const InSession = Schema.Struct({ sessionId: SessionHandle })
export type InSession = typeof InSession.Type

export const SteerSession = Schema.Struct({ ...InSession.fields, signal: SteerSignal })
export type SteerSession = typeof SteerSession.Type

export const RemoveOwnNode = Schema.Struct({ ...InSession.fields, nodeId: NodeId })
export type RemoveOwnNode = typeof RemoveOwnNode.Type

export const AnswerSubmitted = Schema.Struct({ answer: LearnerAnswer, ownNode: Schema.NullOr(OwnNode) })
export type AnswerSubmitted = typeof AnswerSubmitted.Type

/** What the learner last said on the stage. One read, with nothing held open behind it. */
export const LatestAnswer = Schema.Struct({
  /** The beat on the stage now. Null before the first. */
  beatId: Schema.NullOr(BeatId),
  /** The last answer of the session, to whichever beat it was for. */
  answer: Schema.NullOr(LearnerAnswer),
  /** Whether that answer is to the beat on the stage now. */
  answered: Schema.Boolean,
  /** Which way they asked the lesson to go, while this beat is up. */
  steer: Schema.NullOr(StageSteer)
})
export type LatestAnswer = typeof LatestAnswer.Type

/** Everything a page needs to draw a course's stage. With no session open, only the learner's own nodes are left. */
export const CourseStage = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.NullOr(SessionHandle),
  beats: Schema.Array(StageBeat),
  ownNodes: Schema.Array(OwnNode),
  /** The answer to the beat that's up, which the tutor hasn't moved on from. */
  pendingAnswer: Schema.NullOr(LearnerAnswer),
  steer: Schema.NullOr(StageSteer)
})
export type CourseStage = typeof CourseStage.Type

/** Everything kept of a learner's stages, a session at a time and oldest first: closed sessions are in it too. */
export const StageExport = Schema.Struct({
  beats: Schema.Array(StageBeat),
  answers: Schema.Array(LearnerAnswer),
  ownNodes: Schema.Array(OwnNode),
  /** The last way they steered each session. */
  steers: Schema.Array(StageSteer)
})
export type StageExport = typeof StageExport.Type

type Call<I, A, E = never> = (input: I) => Effect.Effect<A, E>

/** One learner's stage, bound to the caller: no call names a learner. A course or session not theirs reads as empty. */
export class StageStore extends Context.Service<
  StageStore,
  {
    readonly showBeat: Call<
      ShowBeat,
      StageBeat,
      SessionClosed | UnknownSkill | IdempotencyConflict | BeatRejected | StageFull
    >
    readonly updateStage: Call<
      UpdateStage,
      StageUpdated,
      SessionClosed | UnknownBeat | BeatNotCurrent | UnknownNode | StageFull
    >
    /** A session's beats in the order they were shown, whether or not it's still open. */
    readonly listBeats: Call<InSession, ReadonlyArray<StageBeat>>
    readonly submitAnswer: Call<
      SubmitAnswer,
      AnswerSubmitted,
      SessionClosed | UnknownBeat | UnknownNode | BeatRejected | StageFull | IdempotencyConflict
    >
    /** Fails once the session is closed, so nobody waits for an answer that can't come. */
    readonly readAnswer: Call<InSession, LatestAnswer, SessionClosed>
    readonly steerSession: Call<SteerSession, StageSteer, SessionClosed>
    /** A course's own nodes, oldest first. */
    readonly listOwnNodes: Call<{ readonly courseId: CourseId }, ReadonlyArray<OwnNode>>
    readonly removeOwnNode: Call<RemoveOwnNode, OwnNode, SessionClosed | UnknownNode>
    /** The stage of the course's open session, the one seen last if there are more. */
    readonly courseStage: Call<{ readonly courseId: CourseId }, CourseStage>
    readonly exportStage: Effect.Effect<StageExport>
  }
>()("@tutor/core/ports/StageStore") {
  /** A stage over wherever its rows are kept. `changed` hears which beat is up after each write that went through. */
  static readonly over = (rows: StageRows, changed: (current: StageBeat) => Effect.Effect<void> = () => Effect.void) =>
    StageStore.of(storeOver(rows, changed))
}

/** A session's stage, and the last way the learner steered it. */
export interface KeptStage extends StageState {
  readonly steer: Option.Option<StageSteer>
}

/** What one write changes. A beat that's there already is replaced. */
export interface StageChange {
  readonly beat?: StageBeat
  readonly answer?: LearnerAnswer
  readonly ownNodes?: ReadonlyArray<OwnNode>
  readonly steer?: StageSteer
  readonly removed?: NodeId
}

/** Where a learner's stages are kept. The rules are the domain's, so this only loads and saves. */
export interface StageRows {
  /** Runs a read and the save that follows from it as one. */
  readonly atomic: <A, E>(write: Effect.Effect<A, E>) => Effect.Effect<A, E>
  readonly load: (sessionId: SessionHandle) => Effect.Effect<KeptStage>
  readonly save: (sessionId: SessionHandle, change: StageChange) => Effect.Effect<void>
  /** The course's open session, the one seen last if there are more. */
  readonly openSession: (courseId: CourseId) => Effect.Effect<Option.Option<SessionHandle>>
  readonly ownNodes: (courseId: CourseId) => Effect.Effect<ReadonlyArray<OwnNode>>
  readonly all: Effect.Effect<StageExport>
}

/** The last answer, and the steer if it came while this beat was up. */
const latestOf = ({ answers, beats, steer }: KeptStage): LatestAnswer => {
  const beatId = beats.at(-1)?.beatId ?? null
  const answer = answers.at(-1) ?? null
  return {
    beatId,
    answer,
    answered: answer !== null && answer.beatId === beatId,
    steer: Option.getOrNull(Option.filter(steer, (asked) => asked.beatId === beatId))
  }
}

const storeOver = (rows: StageRows, changed: (current: StageBeat) => Effect.Effect<void>): StageStore["Service"] => {
  /** Decides on what's kept now, and keeps what came of it, with nothing in between. */
  const write = <A, E>(
    sessionId: SessionHandle,
    decide: (state: KeptStage, at: DateTime.Utc) => Result.Result<A, E>,
    change: (made: A) => StageChange
  ): Effect.Effect<A, E> =>
    Effect.gen(function* () {
      const { current, made } = yield* rows.atomic(
        Effect.gen(function* () {
          const state = yield* rows.load(sessionId)
          const decided = yield* Effect.fromResult(decide(state, yield* DateTime.now))
          const saved = change(decided)
          yield* rows.save(sessionId, saved)
          return { made: decided, current: saved.beat ?? state.beats.at(-1) }
        })
      )
      if (current !== undefined) yield* changed(current)
      return made
    })
  return {
    showBeat: ({ eventId, sessionId, ...draft }) =>
      write(
        sessionId,
        (state, at) =>
          decideShowBeat(state, { sessionId, eventId, at, draft: { ...draft, citations: draft.citations ?? [] } }),
        (beat) => ({ beat })
      ),
    updateStage: (input) =>
      write(
        input.sessionId,
        (state, at) => decideUpdateStage(state, { ...input, at }),
        ({ added, beat }) => ({ beat, ownNodes: added })
      ),
    listBeats: ({ sessionId }) => Effect.map(rows.load(sessionId), ({ beats }) => beats),
    submitAnswer: ({ beatId, eventId, sessionId, ...content }) =>
      write(
        sessionId,
        (state, at) => decideSubmitAnswer(state, { sessionId, eventId, beatId, at, content }),
        ({ answer, ownNode }) => ({ answer, ownNodes: ownNode === null ? [] : [ownNode] })
      ),
    readAnswer: ({ sessionId }) =>
      Effect.filterOrFail(
        rows.load(sessionId),
        ({ session }) => Option.isSome(session),
        () => new SessionClosed({ session: sessionId })
      ).pipe(Effect.map(latestOf)),
    steerSession: ({ sessionId, signal }) =>
      write(
        sessionId,
        (state, at) => decideSteerSession(state, { sessionId, signal, at }),
        (steer) => ({ steer })
      ),
    listOwnNodes: ({ courseId }) => rows.ownNodes(courseId),
    removeOwnNode: ({ nodeId, sessionId }) =>
      write(
        sessionId,
        (state) => decideRemoveOwnNode(state, { sessionId, nodeId }),
        (own) => ({ removed: own.nodeId })
      ),
    courseStage: ({ courseId }) =>
      Effect.gen(function* () {
        const open = yield* rows.openSession(courseId)
        if (Option.isNone(open)) {
          const ownNodes = yield* rows.ownNodes(courseId)
          return { courseId, sessionId: null, beats: [], ownNodes, pendingAnswer: null, steer: null }
        }
        const state = yield* rows.load(open.value)
        const { answer, answered, steer } = latestOf(state)
        const { beats, ownNodes } = state
        return { courseId, sessionId: open.value, beats, ownNodes, pendingAnswer: answered ? answer : null, steer }
      }),
    exportStage: rows.all
  }
}
