import { Array as Arr, type DateTime, Equal, Option, Result } from "effect"
import * as Stage from "../beat.ts"
import { IdempotencyConflict, SessionClosed, UnknownSkill } from "../errors.ts"
import type { CourseId, EventId, SessionHandle, SkillId } from "../ids.ts"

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

const lineId = (scene: { readonly firstLine: number }, i: number) => Stage.NodeId.make(String(scene.firstLine + i))
/** A name something uses for a part of the scene: who uses it, and the name. */
type Reference = readonly [by: string, id: string]

interface Index {
  /** Everything that has an id, in the order it reads. */
  readonly parts: ReadonlyArray<Pick<Stage.ScenePart, "id"> & Partial<Stage.ScenePart>>
  readonly edges: ReadonlyArray<Stage.SceneEdge>
  readonly refs: ReadonlyArray<Reference>
}

const indexOf = (scene: Stage.StageScene): Index => {
  switch (scene._tag) {
    case "ArgumentMap": {
      const { additions = [], conclusion, edges = [], premises } = scene
      const parts = [...premises, conclusion, ...additions.map(({ part }) => part)]
      return { parts, edges, refs: additions.map(({ part, under }) => [`addition "${part.id}"`, under]) }
    }
    case "Timeline": {
      const ends = scene.range === undefined ? [] : [scene.range.from, scene.range.to]
      return { parts: scene.points, edges: [], refs: ends.map((id) => ["the range", id]) }
    }
    case "CodeWalk": {
      const { lines, note } = scene
      const parts = [...lines.map((_, i) => ({ id: lineId(scene, i) })), ...(note === undefined ? [] : [note.part])]
      return { parts, edges: [], refs: note?.line === undefined ? [] : [["the note", String(note.line)]] }
    }
    case "Diagram": {
      const { board, edges, nodes, signals } = scene
      const grouped = (board?.groups ?? []).flatMap((group) => group.nodes)
      const refs = [...Object.keys(signals), ...Object.keys(board?.shapes ?? {}), ...grouped]
      return { parts: nodes, edges, refs: refs.map((id) => ["a signal, shape or group", id]) }
    }
    case "ArtifactBlocks": {
      const graphs = scene.blocks.filter((block) => block._tag === "Graph")
      const parts = [...scene.blocks.map(({ id }) => ({ id })), ...graphs.flatMap(({ nodes }) => nodes)]
      return { parts, edges: graphs.flatMap(({ edges }) => edges), refs: [] }
    }
    case "Passage": {
      const refs = (scene.phrases ?? []).map(({ ref }): Reference => ["a phrase", ref])
      return { parts: scene.units.map(({ ref }) => ({ id: ref })), edges: [], refs }
    }
  }
}

/** The ids a press or an answer can name, in the order they read. */
export const pressable = (scene: Stage.StageScene): ReadonlyArray<Stage.NodeId> =>
  indexOf(scene).parts.map(({ id }) => id)

/** Every set the learner can choose one of: the question's, the guess's, and each block's under its id. */
const choiceSets = ({ ask, guess, scene }: Pick<Stage.BeatDraft, "ask" | "guess" | "scene">) => {
  const blocks = scene._tag === "ArtifactBlocks" ? scene.blocks.filter((block) => block._tag === "Choice") : []
  const asked = ask?._tag === "Choice" ? ask.choices : []
  return [{ id: null, choices: asked }, { id: null, choices: guess?.readings ?? [] }, ...blocks].map(
    ({ choices, id }) => ({ block: id, values: choices.map(({ value }) => value) })
  )
}

const twice = (what: string, values: ReadonlyArray<string>) =>
  Arr.dedupe(values.filter((value, i) => values.indexOf(value) !== i)).map((value) => `${what} "${value}" comes twice`)

/** What keeps a beat from being drawn, as sentences a tutor can act on. */
const problemsOf = (draft: Stage.BeatDraft): ReadonlyArray<string> => {
  const { captions, cues = [], guess, scene } = draft
  const { edges, parts, refs } = indexOf(scene)
  const ids = parts.map(({ id }): string => id)
  const edgeIds = edges.map(Stage.edgeId)
  const absent = (known: ReadonlyArray<string>, named: ReadonlyArray<Reference>) =>
    named.filter(([, id]) => !known.includes(id)).map(([by, id]) => `${by} names "${id}", which isn't in the scene`)
  const ends = edges.flatMap(({ from, to }) => [from, to]).map((id): Reference => ["an edge", id])
  const words = captions.flatMap(({ text }) => text.match(/\S+/gu) ?? []).length
  return [
    ...twice("id", ids),
    ...twice("edge", edgeIds),
    ...choiceSets(draft).flatMap(({ values }) => twice("choice", values)),
    ...absent(ids, ends),
    ...absent([...ids, ...edgeIds], [...refs, ...cues.map(({ part }): Reference => ["a cue", part])]),
    ...cues.filter(({ word }) => word > words).map(({ word }) => `a cue waits for word ${word} of ${words}`),
    ...parts
      .filter(({ madeBy, why }) => madeBy === "tutor" && why === undefined)
      .map(({ id }) => `"${id}" is the tutor's and has no why`),
    ...(guess === undefined ? [] : absent(ids, [["the guess", guess.under]])),
    ...(guess?.readings.every(({ value }) => value !== guess.value)
      ? [`the guess "${guess.value}" isn't one of its readings`]
      : [])
  ]
}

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

/** An answer to any beat of the open session, since the tutor can show the next one while it's being written. */
export const decideSubmitAnswer = (
  state: StageState,
  { at, beatId, content, eventId, sessionId }: SubmitAnswer
): Result.Result<AnswerSubmitted, SubmitError> =>
  Result.gen(function* () {
    yield* openStage(state, sessionId)
    const beat = yield* findBeat(state, beatId)
    const { courseId, scene, skillId } = beat
    const answerId = Stage.AnswerId.make(`answer_${eventId}`)
    const answer: Stage.LearnerAnswer = { ...content, answerId, beatId, sessionId, submittedAt: at }
    const sent = state.answers.find((other) => other.answerId === answerId)
    if (sent !== undefined) {
      const added = state.ownNodes.find(({ nodeId }) => nodeId === `own_${eventId}`) ?? null
      return yield* Equal.equals({ ...sent, submittedAt: at }, answer)
        ? Result.succeed({ answer: sent, ownNode: added })
        : Result.fail(new IdempotencyConflict({ key: eventId }))
    }
    const { pickedChoice, pickedNodeId, selectedSpan, text } = content
    const ids = pressable(scene)
    const own = state.ownNodes.find(({ nodeId }) => nodeId === pickedNodeId)
    if (pickedNodeId !== undefined && own === undefined && !ids.includes(pickedNodeId)) {
      return yield* Result.fail(new Stage.UnknownNode({ nodeId: pickedNodeId }))
    }
    const choices = choiceSets(beat).filter(({ block }) => (pickedNodeId ?? block) === block || block === null)
    const [start, end] = [selectedSpan?.startRef, selectedSpan?.endRef].map((ref) => ids.findIndex((id) => id === ref))
    const problems = [
      ...(Object.keys(content).some((key) => key !== "confidence") ? [] : ["the answer is empty"]),
      ...(pickedChoice === undefined || choices.some(({ values }) => values.includes(pickedChoice))
        ? []
        : [`"${pickedChoice}" isn't one of the choices`]),
      ...(selectedSpan === undefined || (start !== undefined && end !== undefined && start >= 0 && end >= start)
        ? []
        : [`"${selectedSpan.startRef}" to "${selectedSpan.endRef}" isn't a stretch of the scene`])
    ]
    if (Arr.isReadonlyArrayNonEmpty(problems)) return yield* Result.fail(new Stage.BeatRejected({ problems }))
    if (state.answers.length >= Stage.MAX_ANSWERS_PER_SESSION) {
      return yield* full("answers", Stage.MAX_ANSWERS_PER_SESSION)
    }
    const under = own?.under ?? pickedNodeId ?? (scene._tag === "ArgumentMap" ? scene.conclusion.id : undefined)
    const isMap = scene._tag === "ArgumentMap" || scene._tag === "Diagram"
    const joins = isMap && text !== undefined && under !== undefined && ownRoom(state, beat) > 0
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
