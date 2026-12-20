/**
 * A beat is one step of a lesson: what the tutor says, one scene on the
 * stage, what changes as the words come out, and one question at most. It's
 * plain data checked against these schemas, so any agent can write one and
 * every surface draws it with its own components. No scene holds HTML
 * (decision 32).
 */
import { Signal, type TokenKind } from "@tutor/design-system/options"
import { DiagramProblem, DiagramSource, DiagramTypeName } from "@tutor/diagram/types"
import { Schema, Struct } from "effect"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const LineNumber = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

/** Part of what the tutor says. One with a signal names the thing on the stage that carries the same one. */
export const BeatPhrase = Schema.Union([Schema.String, Schema.Struct({ text: Schema.String, signal: Signal })])
export type BeatPhrase = typeof BeatPhrase.Type

const Says = Schema.Array(BeatPhrase)

/** Who put something on the stage. What's in the source is the text itself, so nobody can take it back (decision 13). */
export const MadeBy = Schema.Literals(["source", "tutor", "learner"])
export type MadeBy = typeof MadeBy.Type

/** One thing on the stage: a premise, an example, a point in time. */
export const ScenePart = Schema.Struct({
  /** Unique in its scene. Cues and answers name a part by it. */
  id: Schema.String,
  text: Schema.String,
  madeBy: MadeBy,
  signal: Schema.optional(Signal),
  /** What its menu calls it, when the text is too long for that: "your example". */
  name: Schema.optionalKey(Schema.String),
  /** Why the tutor put it there, in a sentence. */
  why: Schema.optionalKey(Schema.String)
})
export type ScenePart = typeof ScenePart.Type

/** One part leading to another, both named by their ids. */
export const SceneEdge = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  /** In words, for screen readers. Left out, it's made from the two parts' own words. */
  words: Schema.optionalKey(Schema.String),
  /** It argues against what it leads to. */
  against: Schema.optionalKey(Schema.Boolean),
  signal: Schema.optional(Signal)
})
export type SceneEdge = typeof SceneEdge.Type

/** What a cue calls an edge. */
export const edgeId = ({ from, to }: Pick<SceneEdge, "from" | "to">): string => `${from}>${to}`

export const ArgumentMapScene = Schema.TaggedStruct("ArgumentMap", {
  /** What it shows: "Meno's argument". */
  label: Schema.String,
  /** The premises side by side over one conclusion, each leading to the next, or as `edges` says. */
  layout: Schema.Literals(["converging", "chain", "graph"]),
  premises: Schema.Array(ScenePart),
  conclusion: ScenePart,
  edges: Schema.optionalKey(Schema.Array(SceneEdge)),
  /** What sits under a premise or the conclusion, such as the learner's example. */
  additions: Schema.optionalKey(Schema.Array(Schema.Struct({ under: Schema.String, part: ScenePart })))
})
export type ArgumentMapScene = typeof ArgumentMapScene.Type

/** A moment as the source gives it, or an exact one to say in the learner's own zone. */
export const TimelineMoment = Schema.Union([
  Schema.Struct({ words: Schema.String }),
  Schema.Struct({
    at: Schema.DateTimeUtcFromString,
    form: Schema.Literals(["relative", "day", "date", "clock"])
  })
])
export type TimelineMoment = typeof TimelineMoment.Type

export const TimelinePoint = Schema.Struct({
  ...ScenePart.fields,
  when: TimelineMoment,
  detail: Schema.optionalKey(Schema.String)
})
export type TimelinePoint = typeof TimelinePoint.Type

export const TimelineScene = Schema.TaggedStruct("Timeline", {
  label: Schema.String,
  axis: Schema.Literals(["horizontal", "vertical"]),
  points: Schema.Array(TimelinePoint),
  /** A stretch between two points that the tutor is talking about, and what it is. */
  range: Schema.optionalKey(Schema.Struct({ from: Schema.String, to: Schema.String, text: Schema.String }))
})
export type TimelineScene = typeof TimelineScene.Type

const kinds: ReadonlyArray<TokenKind> = ["keyword", "name", "string", "comment", "plain"]

/** One line of code, as runs of one kind each. A cue names it by its number. */
export const CodeWalkLine = Schema.Struct({
  tokens: Schema.Array(Schema.Struct({ kind: Schema.Literals(kinds), text: Schema.String })),
  signal: Schema.optional(Signal)
})
export type CodeWalkLine = typeof CodeWalkLine.Type

const codeFields = {
  label: Schema.String,
  /** The number of the first line, so a scene can show lines 40 to 46. */
  firstLine: LineNumber,
  lines: Schema.Array(CodeWalkLine)
}

export const CodeWalkScene = Schema.TaggedStruct("CodeWalk", {
  ...codeFields,
  /** What the tutor has to say about the code, or about one line of it. */
  note: Schema.optionalKey(Schema.Struct({ line: Schema.optionalKey(LineNumber), part: ScenePart }))
})
export type CodeWalkScene = typeof CodeWalkScene.Type

/** A diagram, and the same thing in words for when it can't be seen or drawn. */
export const DiagramModel = Schema.TaggedStruct("Diagram", {
  label: Schema.String,
  nodes: Schema.Array(ScenePart.mapFields(Struct.omit(["signal"]))),
  edges: Schema.Array(SceneEdge.mapFields(Struct.omit(["signal"]))),
  outline: Schema.Array(Schema.Struct({ text: Schema.String, depth: Count })),
  /** By a node's id, or an edge's. */
  signals: Schema.Record(Schema.String, Signal),
  /** Which of effect-diagram's types it is, so a host knows before it reads `spec`. */
  diagramType: Schema.optionalKey(DiagramTypeName),
  /** What effect-diagram draws. Left out, it's a flowchart of `nodes` and `edges`, which stay the picture where it can't. */
  spec: Schema.optionalKey(DiagramSource),
  /** What the check found, for when it fails. */
  problems: Schema.optionalKey(Schema.Array(DiagramProblem))
})
export type DiagramModel = typeof DiagramModel.Type

const PlotPoint = Schema.Struct({ x: Schema.Finite, y: Schema.Finite })
const PlotRange = Schema.Struct({ from: Schema.Finite, to: Schema.Finite })
const PlotLabel = Schema.Struct({ at: Schema.Finite, label: Schema.String })

const block = { id: Schema.String }

/** What an agent can build a picture of its own from. Each is one of our components, so it's native everywhere. */
export const ArtifactBlock = Schema.TaggedUnion({
  Prose: { ...block, says: Says },
  Quote: { ...block, text: Schema.String, from: Schema.String },
  Code: { ...block, ...codeFields },
  /** Put the sentence that says what it shows in a `Prose` before it. */
  LinePlot: {
    ...block,
    label: Schema.String,
    x: PlotRange,
    y: PlotRange,
    points: Schema.Array(PlotPoint),
    target: Schema.optionalKey(PlotLabel),
    now: Schema.optionalKey(PlotLabel),
    marks: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({
          ...PlotPoint.fields,
          form: Schema.Literals(["dot", "ring"]),
          attention: Schema.optionalKey(Schema.Boolean)
        })
      )
    ),
    ticks: Schema.optionalKey(Schema.Array(PlotLabel))
  },
  BarPlot: {
    ...block,
    label: Schema.String,
    bars: Schema.Array(
      Schema.Struct({
        key: Schema.String,
        value: Schema.Finite,
        tick: Schema.optionalKey(Schema.String),
        words: Schema.String,
        current: Schema.optionalKey(Schema.Boolean)
      })
    )
  },
  Graph: { ...block, label: Schema.String, nodes: Schema.Array(ScenePart), edges: Schema.Array(SceneEdge) },
  Facts: { ...block, facts: Schema.Array(Schema.Struct({ label: Schema.String, value: Schema.String })) },
  Choice: {
    ...block,
    prompt: Schema.String,
    choices: Schema.Array(
      Schema.Struct({ value: Schema.String, label: Schema.String, detail: Schema.optionalKey(Schema.String) })
    )
  }
})
export type ArtifactBlock = typeof ArtifactBlock.Type

export const ArtifactBlocks = Schema.TaggedStruct("ArtifactBlocks", {
  label: Schema.String,
  blocks: Schema.Array(ArtifactBlock)
})
export type ArtifactBlocks = typeof ArtifactBlocks.Type

/** A passage by its reference, "Meno 80d". Its words come from the course's own sources, never from the agent. */
export const PassageScene = Schema.TaggedStruct("Passage", { label: Schema.String, ref: Schema.String })
export type PassageScene = typeof PassageScene.Type

export const Scene = Schema.Union([
  ArgumentMapScene,
  TimelineScene,
  CodeWalkScene,
  DiagramModel,
  ArtifactBlocks,
  PassageScene
])
export type Scene = typeof Scene.Type

const cue = {
  /** It happens once this many words are out, counted over `says`. 0 is before the first. */
  word: Count,
  /** The id of a part or a block, `edgeId` of an edge, or the number of a line. */
  part: Schema.String
}

/** Something that changes on the stage with a word. */
export const Cue = Schema.TaggedUnion({
  /** The part takes this signal, or loses the one it had. */
  Mark: { ...cue, signal: Schema.NullOr(Signal) },
  /** The part joins the stage. Until then it isn't there. */
  Show: cue
})
export type Cue = typeof Cue.Type

/** The one question, and where its answer goes: the answer bar, a part of the stage, or a few choices. */
export const Ask = Schema.TaggedUnion({
  Words: { says: Says },
  Stage: { says: Says },
  Choice: { says: Says, choices: Schema.NonEmptyArray(Schema.Struct({ value: Schema.String, label: Schema.String })) }
})
export type Ask = typeof Ask.Type

export const Beat = Schema.Struct({
  id: Schema.String,
  says: Says,
  scene: Scene,
  cues: Schema.Array(Cue),
  ask: Schema.optionalKey(Ask)
})
export type Beat = typeof Beat.Type
