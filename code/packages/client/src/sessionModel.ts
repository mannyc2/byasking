/** What a session's screen remembers in every app, and what can happen on it. */
import { Confidence, EventId, Level, SkillId } from "@tutor/domain"
import { BeatId, NodeId, SteerSignal } from "@tutor/domain/beat"
import { motion } from "@tutor/design-system/tokens"
import { Duration, Effect, Schedule, Schema, Stream } from "effect"
import { UiSchema } from "effect/ui"

/** What the learner is about to send. Several of these can go together, and any one is enough. */
export const Draft = Schema.Struct({
  text: Schema.String,
  /** The part of the stage they pressed, or the block their choice is in. In a diagram of another type, its key. */
  picked: Schema.NullOr(Schema.String),
  choice: Schema.NullOr(Schema.String),
  span: Schema.NullOr(Schema.Struct({ startRef: NodeId, endRef: NodeId })),
  sure: Schema.Union([Confidence, Schema.Literals(["asking", "skipped"])]),
  /** Their own node that these words take the place of. */
  replaces: Schema.NullOr(NodeId),
  /** What they moved on the live board, in the board's own words. Only our own tutor on the website is told. */
  moves: Schema.Array(Schema.String)
})
export type Draft = typeof Draft.Type

export const emptyDraft: Draft = {
  text: "",
  picked: null,
  choice: null,
  span: null,
  sure: "asking",
  replaces: null,
  moves: []
}

/** What's open over the screen. One at a time. */
export const Panel = UiSchema.TaggedEnum({
  /** Who teaches, on the website. */
  Teacher: {},
  Steer: {},
  Source: { index: Schema.Int },
  Menu: { part: Schema.String },
  Why: { part: Schema.String },
  /** The course's sources, at what the beat cites, in the terminal. */
  Sources: {}
})
export type Panel = typeof Panel.Type

export const Levels = Schema.Record(SkillId, Level)
export type Levels = typeof Levels.Type

/** A level that moved while the screen was open. It's said in full once, and then in a line. */
const News = Schema.NullOr(Schema.Struct({ skill: Schema.String, from: Level, to: Level, settled: Schema.Boolean }))
export type News = typeof News.Type

/** What every app's screen remembers. */
const core = {
  /** How many words of the latest beat are out. */
  revealed: Schema.Int,
  paused: Schema.Boolean,
  draft: Draft,
  sending: Schema.Boolean,
  /** The id of a try that failed, as long as the answer is still the same. */
  again: Schema.NullOr(EventId),
  /** Why the answer didn't go. */
  error: Schema.NullOr(Schema.String),
  /** Why something else didn't. */
  notice: Schema.NullOr(Schema.String),
  /** The answer is in, and the tutor hasn't said anything since. */
  answered: Schema.Boolean,
  slow: Schema.Boolean,
  /** What the learner made of the tutor's guess. */
  reading: Schema.NullOr(Schema.String),
  panel: Schema.NullOr(Panel),
  outline: Schema.Boolean,
  levels: Levels,
  news: News,
  /** The socket has opened once, so a screen without one has lost it. */
  reached: Schema.Boolean
}
export type Core = Schema.Struct.Type<typeof core>
/** What the shared changes read. */
export interface SessionCore extends Core {
  readonly viewing: string | null
}

export const sessionModel = {
  ...core,
  /** The skill the learner came to review, until our tutor is asked to begin with it. */
  opening: Schema.NullOr(SkillId),
  /** The latest beat the screen has heard of. `null` while there's none. */
  beatId: Schema.NullOr(BeatId),
  /** The earlier beat the learner went back to. `null` while they're at the latest. */
  viewing: Schema.NullOr(BeatId)
}

/** A stage nothing has been done on yet: what was pressed, opened or asked belonged to the one before. */
export const untouched = {
  paused: false,
  again: null,
  error: null,
  notice: null,
  answered: false,
  slow: false,
  reading: null,
  panel: null,
  outline: false
} satisfies Partial<SessionCore>

export const freshSession = {
  ...untouched,
  opening: null,
  beatId: null,
  viewing: null,
  revealed: 0,
  draft: emptyDraft,
  sending: false,
  levels: {},
  news: null,
  reached: false
} satisfies Schema.Struct.Type<typeof sessionModel>

/** What a part's own menu can do. */
export const PartAction = Schema.Literals(["why", "not-meant", "edit", "passage", "remove"])

/** What can happen on every app's screen. */
export const sessionMessage = {
  /** The course or its stage was read again. */
  Heard: {},
  SaidWord: {},
  TookLong: {},
  /** Pauses the words, goes on with them, or says them again. */
  PressedPlay: {},
  WentTo: { index: Schema.Int },
  Returned: {},
  PressedPart: { part: Schema.NullOr(Schema.String) },
  PressedUnit: { ref: Schema.String },
  PickedChoice: { block: Schema.NullOr(Schema.String), value: Schema.String },
  PickedSure: { sure: Draft.fields.sure },
  Typed: { text: Schema.String },
  ClearedPick: {},
  PressedSend: {},
  ChangedReading: { value: Schema.String },
  PickedAction: { part: Schema.String, action: PartAction },
  Steered: { signal: SteerSignal },
  /** Something other than an answer went through, or didn't. */
  CallArrived: {},
  CallFailed: { doing: Schema.Literals(["steer", "remove"]) },
  Toggled: { panel: Panel, open: Schema.Boolean },
  ToggledOutline: { open: Schema.Boolean }
}
export const SessionMessage = UiSchema.TaggedEnum(sessionMessage)

/** The text clock: a word at a time, at the pace people read. */
export const wordClock = Stream.fromEffectSchedule(
  Effect.succeed(SessionMessage.SaidWord()),
  Schedule.spaced(Duration.millis(60_000 / motion.readingWpm))
)
/** After this long without a word from the tutor, the screen says it's taking a while. */
export const tookLong = Stream.fromEffect(Effect.as(Effect.sleep("20 seconds"), SessionMessage.TookLong()))
