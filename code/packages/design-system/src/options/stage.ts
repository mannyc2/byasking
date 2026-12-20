/**
 * What the stage's parts take, on every surface. The stage is a pure
 * function of (scene, step): these draw the parts, and a scene composes
 * them. An argument map is `Row` of `Node`s, a `Join`, and a `Node`; a
 * timeline is a `Track` of `Point`s; a code walk-through is `Code` of
 * `CodeLine`s. None of them knows what a premise is.
 */
import type { Axis } from "./layout.ts"
import type { Signal } from "./signal.ts"

export interface SceneOptions {
  readonly label: string
  /** `compact` takes only the room it needs, for previews and the MCP App's inline frame. */
  readonly size?: "full" | "compact"
}

/** One thing on the stage: a premise, a claim, a step, an option. Pressable when given `onPress`. */
export interface NodeOptions<M> {
  /** What it says. */
  readonly label: string
  readonly signal?: Signal | undefined
  /** Something else in the scene carries the signal, so this one steps back. */
  readonly dimmed?: boolean
  readonly onPress?: M | undefined
  /** Set in the reading face, for quoted text. */
  readonly reading?: boolean
  /** Picked by the learner as (part of) an answer: a 2 px ink ring, outside whatever its signal draws. */
  readonly selected?: boolean
}

/** Ordered points on a line: a timeline, the steps of a proof. */
export interface TrackOptions {
  readonly axis?: Axis
  readonly label: string
}

/** One point on a `Track`, with the same `axis` as the track. */
export interface PointOptions {
  readonly axis?: Axis
  readonly signal?: Signal | undefined
}

/** A line the learner can change in place. */
export interface CodeLineEdit<M> {
  /** The line as they have it. */
  readonly value: string
  readonly onUpdate: (value: string) => M
  /** Return was pressed. `undefined` sends nothing, so leave it set while there's nothing to send. */
  readonly onSubmit?: (() => M | undefined) | undefined
  /** Escape was pressed. iOS has no such key, so there it's a button at the end of the line. */
  readonly onCancel?: M | undefined
}

/** One line of code. A signal highlights it. */
export interface CodeLineOptions<M = never> {
  /** Its number in the file, so a scene can show lines 40 to 46. */
  readonly number: number
  readonly signal?: Signal | undefined
  /** Another line carries the signal, so this one steps back. */
  readonly dimmed?: boolean
  /** Makes it a field with the line's text in it. Give such a line no children. */
  readonly editable?: CodeLineEdit<M> | undefined
}

/** What an editable line is called, since its number is all there is to name it by. */
export const codeLineName = ({ number }: Pick<CodeLineOptions, "number">): string => `Line ${number}`

/** What a run of code is. Colour here is quiet: weight and greys. */
export type TokenKind = "keyword" | "name" | "string" | "comment" | "plain"
