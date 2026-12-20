/** What changes on the stage between two steps: the plan a surface animates, or cuts to when motion is reduced. */
import { Schema } from "effect"
import { MorphTokenKind } from "./schema.ts"

const opt = Schema.optionalKey
const Index = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** One run of a line as the new step has it. */
export const MorphToken = Schema.Struct({
  kind: MorphTokenKind,
  text: Schema.String,
  /** It wasn't in the line before. */
  changed: Schema.Boolean,
  /** How many columns to its left or right it was: negative when it was further left. */
  deltaX: Schema.Int,
  /** The run is this blank, and its text is empty. */
  slotId: opt(Schema.String)
})
export type MorphToken = typeof MorphToken.Type

/** A run the new step doesn't have, and the column it was at. */
export const GoneToken = Schema.Struct({ kind: MorphTokenKind, text: Schema.String, column: Index })
export type GoneToken = typeof GoneToken.Type

/**
 * What happened to a line. `move` means it changed places with another; a line that only shifts because others came or
 * went above it is a `stay`, with a `deltaY` that says how far. An `edit` can have moved too.
 */
export const LineChangeKind = Schema.Literals(["enter", "stay", "move", "edit"])
export type LineChangeKind = typeof LineChangeKind.Type

export const LineChange = Schema.Struct({
  id: Schema.String,
  change: LineChangeKind,
  /** Null for a line that's new. */
  fromIndex: Schema.NullOr(Index),
  toIndex: Index,
  /** How many rows below its new place it was: negative when it was above. A surface starts it there and lets it go. */
  deltaY: Schema.Int,
  /** It left the order the other lines kept. */
  moved: Schema.Boolean,
  /** A blank in it came, went, or takes something else. */
  slotChanged: Schema.Boolean,
  tokens: Schema.Array(MorphToken),
  gone: Schema.Array(GoneToken)
})
export type LineChange = typeof LineChange.Type

/** A line the new step doesn't have, at the row it was on. */
export const LineExit = Schema.Struct({
  id: Schema.String,
  fromIndex: Index,
  row: Index,
  tokens: Schema.Array(MorphToken)
})
export type LineExit = typeof LineExit.Type

export const MorphTransition = Schema.Struct({
  /** Null when there was nothing before it. */
  from: Schema.NullOr(Schema.String),
  to: Schema.String,
  /** Cut to the new step. Nothing in the plan has a distance then, and no exit is listed to fade. */
  instant: Schema.Boolean,
  /** Every line of the new step, in its order. */
  lines: Schema.Array(LineChange),
  exits: Schema.Array(LineExit),
  slotChanged: Schema.Boolean,
  /** How many lines each thing happened to. A reduced-motion plan counts its exits too. */
  counts: Schema.Struct({ enter: Index, exit: Index, stay: Index, move: Index, edit: Index })
})
export type MorphTransition = typeof MorphTransition.Type
