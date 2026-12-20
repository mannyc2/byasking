/**
 * The beats our hosted tutor may draw (decision 32): the stage's own scenes, as plain data, never HTML. The shapes are
 * the stage's `Beat` narrowed for a model that writes them: every word is `PlainText`, there are at most three link
 * hues, nothing claims to be the source's own words (only the course's sources can be, decision 13), and a passage,
 * whose words come from those sources, isn't ours to draw. A beat that decodes here is a valid stage beat.
 */
import { PlainText } from "@tutor/domain/text"
import { Schema, Struct } from "effect"

const at = (max: number) => Schema.isMaxLength(max, { message: `it has more than ${max} items` })
const List = <S extends Schema.Top>(item: S, max: number) => Schema.Array(item).check(at(max))

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const LineNumber = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

/** Unique in its beat: what cues and edges name a part by. */
export const PartId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,39}$/u)).annotate({
  description: "A short id such as p1 or premise-a"
})

const Label = PlainText(120)
const Line = PlainText(240)
const Sentence = PlainText(400)

/** Only three, so the words and the picture can be matched by hue at a glance. */
export const LinkHue = Schema.Literals(["link1", "link2", "link3"])
export type LinkHue = typeof LinkHue.Type

export const Signal = Schema.Struct({
  link: Schema.optional(LinkHue),
  state: Schema.optional(Schema.Literals(["agree", "conflict", "attention", "own"]))
})
export type Signal = typeof Signal.Type

export const Phrase = Schema.Union([Sentence, Schema.Struct({ text: Sentence, signal: Signal })])
export type Phrase = typeof Phrase.Type
const Says = List(Phrase, 24)

const partFields = {
  id: PartId,
  text: Line,
  /** Ours, or the learner's own words. Never "source". */
  madeBy: Schema.Literals(["tutor", "learner"]),
  signal: Schema.optional(Signal),
  name: Schema.optionalKey(Label),
  /** Why the tutor put it there, in a sentence. A part the tutor made always says. */
  why: Schema.optionalKey(Sentence)
}
export const Part = Schema.Struct(partFields)
export type Part = typeof Part.Type

const edgeFields = {
  from: PartId,
  to: PartId,
  words: Schema.optionalKey(Line),
  against: Schema.optionalKey(Schema.Boolean)
}
export const Edge = Schema.Struct({ ...edgeFields, signal: Schema.optional(Signal) })
export type Edge = typeof Edge.Type

export const ArgumentMap = Schema.TaggedStruct("ArgumentMap", {
  label: Label,
  layout: Schema.Literals(["converging", "chain", "graph"]),
  premises: List(Part, 6),
  conclusion: Part,
  edges: Schema.optionalKey(List(Edge, 12)),
  additions: Schema.optionalKey(List(Schema.Struct({ under: PartId, part: Part }), 6))
})

const Moment = Schema.Union([
  Schema.Struct({ words: Label }),
  Schema.Struct({ at: Schema.DateTimeUtcFromString, form: Schema.Literals(["relative", "day", "date", "clock"]) })
])

export const Timeline = Schema.TaggedStruct("Timeline", {
  label: Label,
  axis: Schema.Literals(["horizontal", "vertical"]),
  points: List(Schema.Struct({ ...partFields, when: Moment, detail: Schema.optionalKey(Line) }), 12),
  range: Schema.optionalKey(Schema.Struct({ from: PartId, to: PartId, text: Line }))
})

/**
 * Code is drawn as runs of text, never parsed or rendered, so a token may show markup: it is the code being taught.
 * Control characters still can't get in; indent with spaces.
 */
const CodeText = Schema.String.check(
  Schema.isMaxLength(200),
  Schema.makeFilter((text: string) => !/\p{Cc}/u.test(text) || "it contains a control character")
)
const codeFields = {
  label: Label,
  firstLine: LineNumber,
  lines: List(
    Schema.Struct({
      tokens: List(
        Schema.Struct({ kind: Schema.Literals(["keyword", "name", "string", "comment", "plain"]), text: CodeText }),
        40
      ),
      signal: Schema.optional(Signal)
    }),
    40
  )
}

export const CodeWalk = Schema.TaggedStruct("CodeWalk", {
  ...codeFields,
  note: Schema.optionalKey(Schema.Struct({ line: Schema.optionalKey(LineNumber), part: Part }))
})

export const Diagram = Schema.TaggedStruct("Diagram", {
  label: Label,
  nodes: List(Part.mapFields(Struct.omit(["signal"])), 16),
  edges: List(Schema.Struct(edgeFields), 24),
  outline: List(Schema.Struct({ text: Line, depth: Count }), 32),
  /** By a node's id, or an edge's `from>to`. */
  signals: Schema.Record(Schema.String, Signal)
})

const Range = Schema.Struct({ from: Schema.Finite, to: Schema.Finite })
const Point = Schema.Struct({ x: Schema.Finite, y: Schema.Finite })
const Tick = Schema.Struct({ at: Schema.Finite, label: Label })
const block = { id: PartId }

export const Block = Schema.TaggedUnion({
  Prose: { ...block, says: Says },
  Quote: { ...block, text: Sentence, from: Label },
  Code: { ...block, ...codeFields },
  LinePlot: {
    ...block,
    label: Label,
    x: Range,
    y: Range,
    points: List(Point, 200),
    target: Schema.optionalKey(Tick),
    now: Schema.optionalKey(Tick),
    marks: Schema.optionalKey(
      List(
        Schema.Struct({
          ...Point.fields,
          form: Schema.Literals(["dot", "ring"]),
          attention: Schema.optionalKey(Schema.Boolean)
        }),
        12
      )
    ),
    ticks: Schema.optionalKey(List(Tick, 12))
  },
  BarPlot: {
    ...block,
    label: Label,
    bars: List(
      Schema.Struct({
        key: PartId,
        value: Schema.Finite,
        tick: Schema.optionalKey(Label),
        words: Line,
        current: Schema.optionalKey(Schema.Boolean)
      }),
      12
    )
  },
  Graph: { ...block, label: Label, nodes: List(Part, 16), edges: List(Edge, 24) },
  Facts: { ...block, facts: List(Schema.Struct({ label: Label, value: Line }), 12) },
  Choice: {
    ...block,
    prompt: Sentence,
    choices: List(Schema.Struct({ value: PartId, label: Label, detail: Schema.optionalKey(Line) }), 6)
  }
})
export type Block = typeof Block.Type

export const ArtifactBlocks = Schema.TaggedStruct("ArtifactBlocks", { label: Label, blocks: List(Block, 8) })

export const Scene = Schema.Union([ArgumentMap, Timeline, CodeWalk, Diagram, ArtifactBlocks])
export type Scene = typeof Scene.Type

const cue = { word: Count, part: Schema.String.check(Schema.isMaxLength(81)) }
export const Cue = Schema.TaggedUnion({ Mark: { ...cue, signal: Schema.NullOr(Signal) }, Show: cue })
export type Cue = typeof Cue.Type

export const Ask = Schema.TaggedUnion({
  Words: { says: Says },
  Stage: { says: Says },
  Choice: {
    says: Says,
    choices: Schema.NonEmptyArray(Schema.Struct({ value: PartId, label: Label })).check(at(6))
  }
})
export type Ask = typeof Ask.Type

/** One step of a lesson: what the tutor says, one scene, what changes as the words come out, one question at most. */
export const HostedBeat = Schema.Struct({
  id: PartId,
  says: Says,
  scene: Scene,
  cues: List(Cue, 24),
  ask: Schema.optionalKey(Ask)
})
export type HostedBeat = typeof HostedBeat.Type
