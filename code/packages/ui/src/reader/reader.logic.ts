/** A whole text to read, with the learner's highlights and notes in it. */
import type { DisclosureOptions, TextFieldOptions } from "@tutor/design-system/options"
import { Result, Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { PassageOptions } from "../passage/passage.logic.ts"
import { findRef, type RefSection, type RefUnit, rangeWords, sectionsOf } from "../passage/refs.logic.ts"
import type { SourceDetails } from "../source-list/source-list.logic.ts"

export const ReaderState = UiSchema.TaggedEnum({ Loading: {}, Ready: {}, AtReference: { ref: Schema.String } })
export type ReaderState = typeof ReaderState.Type

export interface ReaderOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `beside` is the stage's side, 420 to 480 px wide. */
  readonly layout: "full" | "beside"
  readonly state: ReaderState
  readonly title: string
  readonly details?: SourceDetails | undefined
  /** The text, and what the learner has done to it. */
  readonly text: Omit<PassageOptions<M>, "key" | "source" | "extent" | "at">
  /** The page for a place in the text. */
  readonly hrefOf: (ref: string) => string
  /** Whether the contents are out, where they don't have a column of their own. */
  readonly contents: Pick<DisclosureOptions<M>, "open" | "onToggle">
  readonly jump: {
    readonly value: string
    readonly error?: string | undefined
    readonly onUpdate: (value: string) => M
    /** Answer with `jumpTo`. */
    readonly onSubmit: M
  }
}

/** Where what was typed leads, or why it leads nowhere. */
export const jumpTo = (units: ReadonlyArray<RefUnit>, typed: string): Result.Result<string, string> => {
  const ref = findRef(units, typed)
  if (ref !== undefined) return Result.succeed(ref)
  const [first, last] = [units[0]?.ref, units.at(-1)?.ref]
  const extent = first === undefined || last === undefined ? "" : ` It runs from ${first} to ${last}.`
  return Result.fail(
    typed.trim() === "" ? `Type a reference.${extent}` : `There's no ${typed.trim()} in this text.${extent}`
  )
}

export const jumpField = <M>({ jump, key }: ReaderOptions<M>): TextFieldOptions<M> => ({
  key: `${key}:jump`,
  label: "Jump to a reference, e.g. 82b",
  value: jump.value,
  error: jump.error,
  onUpdate: jump.onUpdate,
  onSubmit: () => jump.onSubmit
})

export interface ContentsLink {
  readonly label: string
  readonly range: string
  readonly href: string
  readonly current: boolean
}

const hereIn = (section: RefSection, at: string | undefined) => section.units.some(({ ref }) => ref === at)

export const readerAt = (state: ReaderState): string | undefined =>
  ReaderState.is("AtReference")(state) ? state.ref : undefined

export const contentsOf = (
  o: Pick<ReaderOptions<unknown>, "hrefOf" | "state" | "text">
): ReadonlyArray<ContentsLink> => {
  const at = readerAt(o.state)
  return sectionsOf(o.text.units).map((section) => ({
    label: section.title,
    range: rangeWords(section),
    href: o.hrefOf(section.from),
    current: hereIn(section, at)
  }))
}

/**
 * The text from the section a jump went to, and the page for the one before.
 * For iOS, where a view can't ask to be scrolled to.
 */
export const openedAt = (
  o: Pick<ReaderOptions<unknown>, "hrefOf" | "state" | "text">
): { readonly units: ReadonlyArray<RefUnit>; readonly earlier?: string } => {
  const at = readerAt(o.state)
  const sections = sectionsOf(o.text.units)
  const here = sections.findIndex((section) => hereIn(section, at))
  const before = sections[here - 1]
  return before === undefined
    ? { units: o.text.units }
    : { units: sections.slice(here).flatMap(({ units }) => units), earlier: o.hrefOf(before.from) }
}

/** Says how to add the first note, where the text can be marked. */
export const noNotesWords = ({ text }: Pick<ReaderOptions<unknown>, "text">): string | undefined =>
  text.onPress !== undefined && (text.notes ?? []).length === 0
    ? "No notes yet. Select a passage by its reference to add one."
    : undefined
