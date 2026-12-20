/**
 * What's on the stage: one beat of a lesson, what the learner answered, and what of theirs stays on the map. A beat is
 * plain data our own components draw, so no field takes markup (decision 32). Tags and field names are the ones
 * `@tutor/ui`'s scenes use.
 */
import { ErrorReporter, Schema } from "effect"
import { Confidence } from "./check.ts"
import { CourseId, SessionHandle, SkillId } from "./ids.ts"
import { PlainText } from "./text.ts"

export const MAX_BEATS_PER_SESSION = 100
export const MAX_ANSWERS_PER_SESSION = 500
/** Per skill. The learner's own nodes stay with the skill, so they outlast the session. */
export const MAX_OWN_NODES = 40

const opt = Schema.optionalKey
const Id = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128))
export const BeatId = Id.pipe(Schema.brand("BeatId"))
export type BeatId = typeof BeatId.Type
export const AnswerId = Id.pipe(Schema.brand("AnswerId"))
export type AnswerId = typeof AnswerId.Type

const Slug = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u)).annotate({
  description: "A short id: letters, digits, _ . : or -"
})
/** One thing on the stage that can be pressed: a part, a block, a passage's unit, or a line of code by its number. */
export const NodeId = Slug.pipe(Schema.brand("NodeId"))
export type NodeId = typeof NodeId.Type

/** What a signal or a cue points at: a node, or an edge as `from>to`. */
const PartRef = Schema.String.check(Schema.isMaxLength(129)).annotate({
  description: "A node's id, an edge as from>to, or a code line's number"
})
export const edgeId = ({ from, to }: { readonly from: string; readonly to: string }): string => `${from}>${to}`

const Text = (max: number) => PlainText(max).check(Schema.isMinLength(1, { message: "it is empty" }))
const Label = Text(120)
const Sentence = Text(400)
/** What the learner wrote, as sent and as it stays on the map. */
export const AnswerText = Text(600)
// Code keeps its spaces and its angle brackets, and is only ever drawn as text. What a reader can't see is refused.
const CodeText = Schema.String.check(
  Schema.isMaxLength(200),
  Schema.isPattern(/^(?:\t|[^\p{Cc}\p{Cf}])*$/u, { message: "it contains a line break or an invisible character" })
).annotate({ description: "One run of code on one line, at most 200 characters" })

const list = <S extends Schema.Constraint>(item: S, min: number, max: number) =>
  Schema.Array(item).check(Schema.isMinLength(min), Schema.isMaxLength(max))
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const LineNumber = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100_000 }))

/** What a tutor can mark with. `own` isn't here: that mark is the learner's (decision 19). */
export const TutorSignal = Schema.Struct({
  link: opt(Schema.Literals(["link1", "link2", "link3"])),
  state: opt(Schema.Literals(["agree", "conflict", "attention"]))
})
const signal = { signal: opt(TutorSignal) }

/** A whole sentence the tutor says, and the phrases in it that match something on the stage. */
export const Caption = Schema.Struct({
  text: Sentence,
  marks: opt(list(Schema.Struct({ phrase: Label, signal: TutorSignal }), 0, 8))
})
export type Caption = typeof Caption.Type

const part = {
  id: NodeId,
  text: Text(240),
  madeBy: Schema.Literals(["source", "tutor", "learner"]),
  name: opt(Label),
  why: opt(Text(240)).annotateKey({ description: "One sentence. Needed when madeBy is tutor" })
}
const edge = { from: NodeId, to: NodeId, words: opt(Label), against: opt(Schema.Boolean) }
export const ScenePart = Schema.Struct({ ...part, ...signal })
export type ScenePart = typeof ScenePart.Type
export const SceneEdge = Schema.Struct({ ...edge, ...signal })
export type SceneEdge = typeof SceneEdge.Type

const TokenKind = Schema.Literals(["keyword", "name", "string", "comment", "plain"])
const CodeLine = Schema.Struct({ tokens: list(Schema.Struct({ kind: TokenKind, text: CodeText }), 0, 60), ...signal })
const code = { label: Label, firstLine: LineNumber, lines: list(CodeLine, 1, 60) }

const Choices = list(Schema.Struct({ value: Slug, label: Label, detail: opt(Text(240)) }), 2, 6)
const Range = Schema.Struct({ from: Schema.Finite, to: Schema.Finite })
const PlotLabel = Schema.Struct({ at: Schema.Finite, label: Label })
const point = { x: Schema.Finite, y: Schema.Finite }
const PlotMark = Schema.Struct({ ...point, form: Schema.Literals(["dot", "ring"]), attention: opt(Schema.Boolean) })
const bar = { key: Slug, value: Schema.Finite, tick: opt(Label), words: Label, current: opt(Schema.Boolean) }
const block = { id: NodeId }

/** What a tutor can build a picture of its own from. Each is one of our components. */
export const ArtifactBlock = Schema.TaggedUnion({
  Prose: { ...block, says: list(Caption, 1, 8) },
  Quote: { ...block, text: Sentence, from: Label },
  Code: { ...block, ...code },
  LinePlot: {
    ...block,
    label: Label,
    x: Range,
    y: Range,
    points: list(Schema.Struct(point), 2, 200),
    target: opt(PlotLabel),
    now: opt(PlotLabel),
    marks: opt(list(PlotMark, 0, 24)),
    ticks: opt(list(PlotLabel, 0, 12))
  },
  BarPlot: { ...block, label: Label, bars: list(Schema.Struct(bar), 1, 40) },
  Graph: { ...block, label: Label, nodes: list(ScenePart, 1, 24), edges: list(SceneEdge, 0, 48) },
  Facts: { ...block, facts: list(Schema.Struct({ label: Label, value: Text(240) }), 1, 12) },
  Choice: { ...block, prompt: Sentence, choices: Choices }
})

const BoardShape = Schema.Literals(["box", "round", "stadium", "diamond", "circle", "cylinder", "note"])
/** How a board lays the diagram out: the part of an effect-diagram flowchart that isn't in the nodes and edges. */
export const DiagramBoard = Schema.Struct({
  direction: Schema.Literals(["down", "up", "right", "left"]),
  shapes: opt(Schema.Record(Schema.String, BoardShape)),
  groups: opt(list(Schema.Struct({ id: NodeId, label: Label, nodes: list(NodeId, 1, 24) }), 0, 8))
})

const TimelineMoment = Schema.Union([
  Schema.Struct({ words: Label }),
  Schema.Struct({ at: Schema.DateTimeUtcFromString, form: Schema.Literals(["relative", "day", "date", "clock"]) })
])
const TimelinePoint = Schema.Struct({ ...part, ...signal, when: TimelineMoment, detail: opt(Text(240)) })
const Unit = Schema.Struct({ ref: NodeId, text: Text(2000), heading: opt(Label) })
const Phrase = Schema.Struct({ ref: NodeId, words: Text(2000), signal: TutorSignal })

/** The one thing on the stage. Every kind is typed data for one of our own drawings. */
export const StageScene = Schema.TaggedUnion({
  ArgumentMap: {
    label: Label,
    layout: Schema.Literals(["converging", "chain", "graph"]),
    premises: list(ScenePart, 1, 12),
    conclusion: ScenePart,
    edges: opt(list(SceneEdge, 0, 48)),
    additions: opt(list(Schema.Struct({ under: NodeId, part: ScenePart }), 0, 12))
  },
  Timeline: {
    label: Label,
    axis: Schema.Literals(["horizontal", "vertical"]),
    points: list(TimelinePoint, 1, 24),
    range: opt(Schema.Struct({ from: NodeId, to: NodeId, text: Label }))
  },
  CodeWalk: { ...code, note: opt(Schema.Struct({ line: opt(LineNumber), part: ScenePart })) },
  Diagram: {
    label: Label,
    nodes: list(Schema.Struct(part), 1, 48),
    edges: list(Schema.Struct(edge), 0, 96),
    /** The same thing in words, for when it can't be seen or drawn. */
    outline: list(Schema.Struct({ text: Text(240), depth: Count.check(Schema.isLessThanOrEqualTo(6)) }), 1, 96),
    signals: Schema.Record(PartRef, TutorSignal),
    board: opt(DiagramBoard)
  },
  ArtifactBlocks: { label: Label, blocks: list(ArtifactBlock, 1, 12) },
  Passage: { label: Label, source: Label, units: list(Unit, 1, 60), phrases: opt(list(Phrase, 0, 24)) }
})
export type StageScene = typeof StageScene.Type
export const {
  ArgumentMap: ArgumentMapScene,
  ArtifactBlocks: ArtifactBlocksScene,
  CodeWalk: CodeWalkScene,
  Diagram: DiagramScene,
  Passage: PassageScene,
  Timeline: TimelineScene
} = StageScene.cases

/** A signal put on part of the scene after the fact, or null to take its signal away. */
export const StageMark = Schema.Struct({ part: PartRef, signal: Schema.NullOr(TutorSignal) })
export type StageMark = typeof StageMark.Type
const cue = { word: Count, part: PartRef }
/** A change that comes with a word, counted over every caption. 0 is before the first. */
export const StageCue = Schema.TaggedUnion({ Mark: { ...cue, ...StageMark.fields }, Show: cue })

const says = { says: Caption }
/** The one question, and where its answer goes: the answer bar, the stage, or a few choices. */
export const StageAsk = Schema.TaggedUnion({ Words: says, Stage: says, Choice: { ...says, choices: Choices } })

/** What the tutor read into the learner's words, stated so it can be changed (decision 12). */
export const StageGuess = Schema.Struct({
  under: NodeId,
  lead: Label,
  value: Slug,
  readings: list(Schema.Struct({ value: Slug, words: Text(240) }), 2, 6)
})

const Citation = Schema.Struct({ label: Label, title: Label, passage: opt(Sentence) })
/** A beat as a tutor writes it. */
export const BeatDraft = Schema.Struct({
  skillId: SkillId,
  title: Label,
  scene: StageScene,
  captions: list(Caption, 1, 12),
  ask: Schema.NullOr(StageAsk),
  guess: opt(StageGuess),
  cues: opt(list(StageCue, 0, 48)),
  citations: list(Citation, 0, 8)
})
export type BeatDraft = typeof BeatDraft.Type

export const StageBeat = Schema.Struct({
  beatId: BeatId,
  sessionId: SessionHandle,
  courseId: CourseId,
  /** Its place in the session, from 1. The highest is the one on the stage now. */
  seq: LineNumber,
  /** Goes up each time the beat is marked or added to, so an open page knows to draw it again. */
  revision: LineNumber,
  ...BeatDraft.fields,
  /** What the tutor marked since it was shown, one for each part, over the scene's own signals. */
  marks: Schema.Array(StageMark),
  /** The one part to look at now. */
  focus: Schema.NullOr(PartRef),
  createdAt: Schema.DateTimeUtcFromString
})
export type StageBeat = typeof StageBeat.Type

/** Everything an answer can carry. One of them is enough, and confidence alone isn't one. */
export const AnswerContent = Schema.Struct({
  pickedNodeId: opt(NodeId),
  pickedChoice: opt(Slug),
  selectedSpan: opt(Schema.Struct({ startRef: NodeId, endRef: NodeId })),
  text: opt(AnswerText),
  confidence: opt(Confidence)
})
export type AnswerContent = typeof AnswerContent.Type
export const LearnerAnswer = Schema.Struct({
  answerId: AnswerId,
  beatId: BeatId,
  sessionId: SessionHandle,
  ...AnswerContent.fields,
  submittedAt: Schema.DateTimeUtcFromString
})
export type LearnerAnswer = typeof LearnerAnswer.Type

/** Something the learner put on the map. It stays with the skill until they remove it. */
export const OwnNode = Schema.Struct({
  nodeId: NodeId,
  courseId: CourseId,
  skillId: SkillId,
  beatId: BeatId,
  under: NodeId,
  text: AnswerText,
  createdAt: Schema.DateTimeUtcFromString
})
export type OwnNode = typeof OwnNode.Type

export const SteerSignal = Schema.Literals(["harder", "easier", "just_tell_me"])
export type SteerSignal = typeof SteerSignal.Type

/** Which way the learner asked the lesson to go, and during which beat. */
export const StageSteer = Schema.Struct({
  sessionId: SessionHandle,
  beatId: Schema.NullOr(BeatId),
  signal: SteerSignal,
  at: Schema.DateTimeUtcFromString
})
export type StageSteer = typeof StageSteer.Type

export class BeatRejected extends Schema.TaggedError<BeatRejected, { readonly brand: unique symbol }>()(
  "BeatRejected",
  { problems: Schema.NonEmptyArray(Schema.String) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The stage can't take that: ${this.problems.join("; ")}. Everything on it goes by an id that has to be in the scene. Fix: correct each of these and send the call again.`
  }
}

export class UnknownBeat extends Schema.TaggedError<UnknownBeat, { readonly brand: unique symbol }>()("UnknownBeat", {
  beatId: BeatId
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No beat ${this.beatId} in this session. Beat ids come from show_beat. Fix: use the beatId show_beat returned.`
  }
}

export class UnknownNode extends Schema.TaggedError<UnknownNode, { readonly brand: unique symbol }>()("UnknownNode", {
  nodeId: Schema.String
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Nothing called "${this.nodeId}" is on the stage. Ids come from the beat's own scene. Fix: use an id from that scene.`
  }
}

export class BeatNotCurrent extends Schema.TaggedError<BeatNotCurrent, { readonly brand: unique symbol }>()(
  "BeatNotCurrent",
  { beatId: BeatId, current: BeatId }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Beat ${this.beatId} isn't on the stage any more. Only the latest beat can change, and that is ${this.current}. Fix: send the change for ${this.current}, or call show_beat.`
  }
}

export class StageFull extends Schema.TaggedError<StageFull, { readonly brand: unique symbol }>()("StageFull", {
  of: Schema.Literals(["beats", "answers", "own nodes"]),
  limit: Count
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    const fix = this.of === "own nodes" ? "ask the learner to remove some" : "end this session and start another"
    return `The stage already holds ${this.limit} ${this.of}. That is as many as it keeps. Fix: ${fix}.`
  }
}
