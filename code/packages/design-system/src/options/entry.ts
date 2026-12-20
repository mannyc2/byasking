/** Fields for one kind of value each. All of them take a label, a hint and an error, as `TextField` does. */
import type { DateTime, Redacted } from "effect"
import type { FieldOptions } from "./action.ts"

/** A key or password. It starts empty, and once saved only its ending is ever shown. */
export interface SecretFieldOptions<M> extends FieldOptions {
  readonly value: Redacted.Redacted<string>
  readonly placeholder?: string
  readonly onUpdate: (value: Redacted.Redacted<string>) => M
  /** Set once there's a saved one. The field then shows its ending, with Replace. */
  readonly saved?: { readonly ending: string; readonly onReplace: M } | undefined
}

/** A short code copied from another screen. */
export interface CodeFieldOptions<M> extends FieldOptions {
  /** What's typed so far, in capitals. */
  readonly value: string
  readonly length: number
  readonly onUpdate: (value: string) => M
}

/** What a code field keeps of what was typed or pasted: letters and digits, in capitals, up to its length. */
export const codeCharacters = (typed: string, length: number): string =>
  typed
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, length)

/** One of many, so they stay out of view until asked for. For a handful, use `ChoiceGroup`. */
export interface SelectFieldOptions<M, V extends string> extends FieldOptions {
  readonly value: V
  readonly choices: ReadonlyArray<{ readonly value: V; readonly label: string }>
  readonly onPick: (value: V) => M
}

export interface DateFieldOptions<M> extends FieldOptions {
  readonly value: DateTime.Utc | null
  /** Sent when the learner finishes, not on each key. `null` when they clear it. */
  readonly onCommit: (value: DateTime.Utc | null) => M
}

export interface TimeFieldOptions<M> extends FieldOptions {
  /** A time of day with no zone, as "08:00". */
  readonly value: string | null
  /** Sent each time the field holds a whole time. `null` when the learner clears it. */
  readonly onCommit: (value: string | null) => M
}

/** A value on a range, where about right is good enough. Its words say what the number means. */
export interface SliderOptions<M> extends FieldOptions {
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step: number
  /** "250 words a minute". */
  readonly words: string
  /** Words under the track, each below its own value: "Slower" at 150, "Usual" at 250. */
  readonly marks?: ReadonlyArray<{ readonly at: number; readonly label: string }>
  readonly onMove: (value: number) => M
}

export type FileProblem = "too-many-files" | "invalid-type" | "file-too-large"

/** A file to read in. `Picked` is what the surface calls a file. */
export interface FileDropOptions<M, Picked> extends FieldOptions {
  /** What can go here: "Drop a PDF or a text file". */
  readonly prompt: string
  /** MIME types or extensions: "application/pdf", ".txt". */
  readonly accept?: ReadonlyArray<string>
  readonly maxMegabytes?: number
  readonly onPick: (file: Picked) => M
  readonly onReject: (problem: FileProblem) => M
}
