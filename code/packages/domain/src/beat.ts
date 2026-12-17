import { Schema } from "effect"
import { SkillId } from "./ids.ts"

/**
 * A beat is one step of a lesson: the tutor's words, one scene on the stage, cues that tie the two together, and
 * one ask. M2 shows Diagram scenes only. Passage waits for corpora (M3), Artifact for the artifact Worker, and the
 * code morph for M5, so the input schema doesn't offer them yet.
 */

/** A SHA-256 of the checked body, so one beat is stored once however often it's shown. */
export const BeatId = Schema.String.check(Schema.isPattern(/^b_[0-9a-f]{64}$/)).pipe(Schema.brand("BeatId"))
export type BeatId = typeof BeatId.Type

/** Colour carries only signals: a link hue, a state, or both (design system v0.4). */
export const SignalLink = Schema.Literals(["link1", "link2", "link3"])
export const SignalState = Schema.Literals(["agree", "conflict", "attention", "own"])
export const Signal = Schema.Struct({ link: Schema.optional(SignalLink), state: Schema.optional(SignalState) })
export type Signal = typeof Signal.Type

const ItemId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,31}$/)).annotate({
  description: "Lower case letters, digits, - and _; at most 32 characters; unique in the beat"
})

/** A tutor-made thing on the stage. Every one says why it's there, and a guess names what else it could be. */
export const Item = Schema.Struct({
  id: ItemId,
  text: Schema.String.annotate({ description: "Plain text, at most 120 characters" }),
  signal: Schema.optional(Signal),
  guess: Schema.optional(Schema.Struct({
    stated: Schema.String.annotate({ description: "The tutor's reading, at most 120 characters" }),
    alternatives: Schema.Array(Schema.String).annotate({ description: "One to four other readings" })
  })),
  why: Schema.String.annotate({ description: "Why the tutor put this here, at most 280 characters" }),
  step: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 9 }))).annotate({
    description: "The step from which it shows; 0 or left out shows it from the start"
  })
})
export type Item = typeof Item.Type

/** Premises joined to what follows from them. M2 draws one join per beat, under the premises. */
export const Join = Schema.Struct({
  from: Schema.Array(ItemId),
  to: ItemId,
  signal: Schema.optional(Signal)
})
export type Join = typeof Join.Type

export const Scene = Schema.TaggedUnion({
  Diagram: { nodes: Schema.Array(Item), joins: Schema.Array(Join) }
})
export type Scene = typeof Scene.Type

/** Moves the scene to `step` when word `word` (counted from 0) of caption `caption` is reached. */
export const Cue = Schema.Struct({ caption: Schema.Int, word: Schema.Int, step: Schema.Int })
export type Cue = typeof Cue.Type

export const Ask = Schema.TaggedUnion({
  text: { prompt: Schema.String },
  choice: { prompt: Schema.String, options: Schema.Array(Item) },
  stage: { prompt: Schema.String, pick: Schema.Literals(["node"]) }
})
export type Ask = typeof Ask.Type

/** What an agent sends to show_beat. The course comes from the session. */
export const BeatInput = Schema.Struct({
  skillId: SkillId,
  captions: Schema.Array(Schema.String).annotate({
    description: "The tutor's words, one to six short captions of plain text, each at most 300 characters"
  }),
  scene: Scene,
  cues: Schema.Array(Cue),
  ask: Ask
})
export type BeatInput = typeof BeatInput.Type

/** A checked beat as it's stored and shown. */
export const Beat = Schema.Struct({
  ...BeatInput.fields,
  madeBy: Schema.Literals(["agent", "ours"])
})
export type Beat = typeof Beat.Type

/** What the learner sent: typed words, picked items, or both. */
export const Answer = Schema.Struct({
  text: Schema.NullOr(Schema.String),
  picked: Schema.Array(Schema.String)
})
export type Answer = typeof Answer.Type
