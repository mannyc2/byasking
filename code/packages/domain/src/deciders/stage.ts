import { Array as Arr, type DateTime, Equal, Option, Result, Struct } from "effect"
import * as Stage from "../beat.ts"
import { IdempotencyConflict, SessionClosed, UnknownSkill } from "../errors.ts"
import type { CourseId, EventId, SessionHandle, SkillId } from "../ids.ts"
import { choiceSets, indexOf, pressable, problemsOf } from "../scene.ts"

/** An open session, and the skills of the course it tutors. */
export interface StageSession {
  readonly sessionId: SessionHandle
  readonly courseId: CourseId
  readonly skills: ReadonlyArray<SkillId>
}

/** What a stage decision reads: the session if it's open, what it holds so far, and the course's own nodes. */
export interface StageState {
  readonly session: Option.Option<StageSession>
  /** In order, so the last is the one on the stage. */
  readonly beats: ReadonlyArray<Stage.StageBeat>
  readonly answers: ReadonlyArray<Stage.LearnerAnswer>
  readonly ownNodes: ReadonlyArray<Stage.OwnNode>
}

/** Which session a call is for, and when it came. */
interface Call {
  readonly sessionId: SessionHandle
  readonly at: DateTime.Utc
}
/** A write, and the id a retry repeats. What it makes is named after that id, so a retry finds it. */
interface Write extends Call {
  readonly eventId: EventId
}

const openStage = (state: StageState, sessionId: SessionHandle): Result.Result<StageSession, SessionClosed> =>
  Result.fromOption(
    Option.filter(state.session, (session) => session.sessionId === sessionId),
    () => new SessionClosed({ session: sessionId })
  )

const findBeat = (state: StageState, beatId: Stage.BeatId): Result.Result<Stage.StageBeat, Stage.UnknownBeat> =>
  Result.fromNullishOr(
    state.beats.find((beat) => beat.beatId === beatId),
    () => new Stage.UnknownBeat({ beatId })
  )

const full = (of: Stage.StageFull["of"], limit: number) => Result.fail(new Stage.StageFull({ of, limit }))

const ownNode = (eventId: EventId, i: number, content: Omit<Stage.OwnNode, "nodeId">): Stage.OwnNode => ({
  ...content,
  nodeId: Stage.NodeId.make(`own_${eventId}${i === 0 ? "" : `_${i}`}`)
})

const ownRoom = ({ ownNodes }: StageState, { courseId, skillId }: Stage.StageBeat) =>
  Stage.MAX_OWN_NODES - ownNodes.filter((own) => own.courseId === courseId && own.skillId === skillId).length

export interface ShowBeat extends Write {
  readonly draft: Stage.BeatDraft
}

type ShowBeatError = SessionClosed | UnknownSkill | IdempotencyConflict | Stage.BeatRejected | Stage.StageFull

/** The next beat of an open session, or the one this same call already showed. */
export const decideShowBeat = (
  state: StageState,
  { at, draft, eventId, sessionId }: ShowBeat
): Result.Result<Stage.StageBeat, ShowBeatError> =>
  Result.gen(function* () {
    const { courseId, skills } = yield* openStage(state, sessionId)
    const beatId = Stage.BeatId.make(`beat_${eventId}`)
    const shown = state.beats.find((beat) => beat.beatId === beatId)
    if (shown !== undefined) {
      const same = Equal.equals(shown, { ...shown, ...draft })
      return yield* same ? Result.succeed(shown) : Result.fail(new IdempotencyConflict({ key: eventId }))
    }
    if (!skills.includes(draft.skillId)) return yield* Result.fail(new UnknownSkill({ skillId: draft.skillId }))
    const problems = problemsOf(draft)
    if (Arr.isReadonlyArrayNonEmpty(problems)) return yield* Result.fail(new Stage.BeatRejected({ problems }))
    if (state.beats.length >= Stage.MAX_BEATS_PER_SESSION) return yield* full("beats", Stage.MAX_BEATS_PER_SESSION)
    const seq = (state.beats.at(-1)?.seq ?? 0) + 1
    return { ...draft, beatId, sessionId, courseId, seq, revision: 1, marks: [], focus: null, createdAt: at }
  })

export interface UpdateStage extends Write {
  readonly beatId: Stage.BeatId
  readonly signals?: ReadonlyArray<Stage.StageMark> | undefined
  /** The one part to look at now, or null for none. Left out, it stays as it is. */
  readonly focus?: string | null | undefined
  readonly ownNodes?: ReadonlyArray<Pick<Stage.OwnNode, "under" | "text">> | undefined
}

export interface StageUpdated {
  readonly beat: Stage.StageBeat
  readonly added: ReadonlyArray<Stage.OwnNode>
}

type UpdateError = SessionClosed | Stage.UnknownBeat | Stage.BeatNotCurrent | Stage.UnknownNode | Stage.StageFull

/** Marks on the beat that's up, and what the learner said added to it as their own. */
export const decideUpdateStage = (
  state: StageState,
  { at, beatId, eventId, focus, ownNodes = [], sessionId, signals = [] }: UpdateStage
): Result.Result<StageUpdated, UpdateError> =>
  Result.gen(function* () {
    yield* openStage(state, sessionId)
    const beat = yield* findBeat(state, beatId)
    const current = state.beats.at(-1)?.beatId ?? beatId
    if (current !== beatId) return yield* Result.fail(new Stage.BeatNotCurrent({ beatId, current }))
    const { courseId, scene, skillId } = beat
    const { edges, parts } = indexOf(scene)
    const ids = parts.map(({ id }): string => id)
    const pointed = [...signals.map(({ part }) => part), ...(typeof focus === "string" ? [focus] : [])]
    const unknown = [
      ...pointed.filter((id) => ![...ids, ...edges.map(Stage.edgeId)].includes(id)),
      ...ownNodes.map(({ under }) => under).filter((id) => !ids.includes(id))
    ]
    if (unknown[0] !== undefined) return yield* Result.fail(new Stage.UnknownNode({ nodeId: unknown[0] }))
    const added = ownNodes
      .map(({ text, under }, i) => ownNode(eventId, i, { courseId, skillId, beatId, under, text, createdAt: at }))
      .filter(({ nodeId }) => state.ownNodes.every((own) => own.nodeId !== nodeId))
    if (added.length > ownRoom(state, beat)) return yield* full("own nodes", Stage.MAX_OWN_NODES)
    const kept = beat.marks.filter(({ part }) => signals.every((signal) => signal.part !== part))
    const next = { ...beat, marks: [...kept, ...signals], focus: focus === undefined ? beat.focus : focus }
    const changed = added.length > 0 || !Equal.equals(next, beat)
    return { beat: changed ? { ...next, revision: beat.revision + 1 } : beat, added }
  })

export interface SubmitAnswer extends Write {
  readonly beatId: Stage.BeatId
  readonly content: Stage.AnswerContent
}

export interface AnswerSubmitted {
  readonly answer: Stage.LearnerAnswer
  /** The learner's words as they join the map, when the scene is one and there's room. */
  readonly ownNode: Stage.OwnNode | null
}

type SubmitError = Exclude<UpdateError, Stage.BeatNotCurrent> | Stage.BeatRejected | IdempotencyConflict

/** What's wrong with an answer to this beat, in words. `ids` are the scene's parts, in the order they're read. */
const answerProblems = (
  beat: Stage.StageBeat,
  content: Stage.AnswerContent,
  ids: ReadonlyArray<string>
): ReadonlyArray<string> => {
  const { pickedChoice, pickedNodeId, selectedSpan } = content
  const problems: Array<string> = []
  if (Struct.keys(content).every((key) => key === "confidence")) problems.push("the answer is empty")
  const choices = choiceSets(beat).filter(({ block }) => (pickedNodeId ?? block) === block || block === null)
  if (pickedChoice !== undefined && !choices.some(({ values }) => values.includes(pickedChoice))) {
    problems.push(`"${pickedChoice}" isn't one of the choices`)
  }
  if (selectedSpan !== undefined) {
    const { endRef, startRef } = selectedSpan
    const start = ids.findIndex((id) => id === startRef)
    if (start < 0 || ids.findIndex((id) => id === endRef) < start) {
      problems.push(`"${startRef}" to "${endRef}" isn't a stretch of the scene`)
    }
  }
  return problems
}

/** What the learner's words hang from when they join the map, if the scene is one and they go anywhere on it. */
const joinsUnder = ({ scene }: Stage.StageBeat, own: Stage.OwnNode | undefined, picked: Stage.NodeId | undefined) => {
  if (scene._tag === "ArgumentMap") return own?.under ?? picked ?? scene.conclusion.id
  return scene._tag === "Diagram" ? (own?.under ?? picked) : undefined
}

/** An answer to any beat of the open session, since the tutor can show the next one while it's being written. */
export const decideSubmitAnswer = (
  state: StageState,
  { at, beatId, content, eventId, sessionId }: SubmitAnswer
): Result.Result<AnswerSubmitted, SubmitError> =>
  Result.gen(function* () {
    yield* openStage(state, sessionId)
    const beat = yield* findBeat(state, beatId)
    const { courseId, skillId } = beat
    const answerId = Stage.AnswerId.make(`answer_${eventId}`)
    const answer: Stage.LearnerAnswer = { ...content, answerId, beatId, sessionId, submittedAt: at }
    const sent = state.answers.find((other) => other.answerId === answerId)
    if (sent !== undefined) {
      const added = state.ownNodes.find(({ nodeId }) => nodeId === `own_${eventId}`) ?? null
      return yield* Equal.equals({ ...sent, submittedAt: at }, answer)
        ? Result.succeed({ answer: sent, ownNode: added })
        : Result.fail(new IdempotencyConflict({ key: eventId }))
    }
    const { pickedNodeId, text } = content
    const ids = pressable(beat.scene)
    const own = state.ownNodes.find(({ nodeId }) => nodeId === pickedNodeId)
    if (pickedNodeId !== undefined && own === undefined && !ids.includes(pickedNodeId)) {
      return yield* Result.fail(new Stage.UnknownNode({ nodeId: pickedNodeId }))
    }
    const problems = answerProblems(beat, content, ids)
    if (Arr.isReadonlyArrayNonEmpty(problems)) return yield* Result.fail(new Stage.BeatRejected({ problems }))
    if (state.answers.length >= Stage.MAX_ANSWERS_PER_SESSION) {
      return yield* full("answers", Stage.MAX_ANSWERS_PER_SESSION)
    }
    const under = joinsUnder(beat, own, pickedNodeId)
    const joins = text !== undefined && under !== undefined && ownRoom(state, beat) > 0
    return {
      answer,
      ownNode: joins ? ownNode(eventId, 0, { courseId, skillId, beatId, under, text, createdAt: at }) : null
    }
  })

/** Which way the learner wants it to go, kept with the beat that was up when they asked. */
export const decideSteerSession = (
  state: StageState,
  { at, sessionId, signal }: Call & { readonly signal: Stage.SteerSignal }
): Result.Result<Stage.StageSteer, SessionClosed> =>
  Result.map(openStage(state, sessionId), () => ({ sessionId, beatId: state.beats.at(-1)?.beatId ?? null, signal, at }))

/** The node to take off the map. Only the learner's own are kept apart, so nothing else can be named here. */
export const decideRemoveOwnNode = (
  state: StageState,
  { nodeId, sessionId }: { readonly sessionId: SessionHandle; readonly nodeId: Stage.NodeId }
): Result.Result<Stage.OwnNode, SessionClosed | Stage.UnknownNode> =>
  Result.flatMap(openStage(state, sessionId), () =>
    Result.fromNullishOr(
      state.ownNodes.find((own) => own.nodeId === nodeId),
      () => new Stage.UnknownNode({ nodeId })
    )
  )
