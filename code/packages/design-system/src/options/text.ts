/** What the text primitives take, on every surface. */
import type { TypeRole } from "../tokens.ts"

export type Tone = "default" | "quiet" | "muted"

export interface TextOptions {
  readonly role?: TypeRole
  readonly tone?: Tone
  /** Keep on one line: times, prices, units. */
  readonly nowrap?: boolean
  /** Tabular figures, for numbers in columns. */
  readonly numeric?: boolean
}

export type HeadingLevel = 1 | 2 | 3

/** The look a heading has when its caller doesn't pick one. */
export const headingRoles = { 1: "title", 2: "heading", 3: "subheading" } as const satisfies Record<
  HeadingLevel,
  TypeRole
>
