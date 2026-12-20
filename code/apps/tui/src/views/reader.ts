/** A text a page at a time, as the server serves it: what to ask for, and what comes before and after. */
import type { PassageView } from "@tutor/core/capabilities/corpus"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"

/** The page `80d` is on, or the section `sec-1.2` is in. */
const PAGE = /^(sec-)?(\d+)/
const RANGE = /\d[a-e]?\s*[-–]/

const pageOf = (ref: string) => {
  const [page, prefix = "", number] = PAGE.exec(ref) ?? []
  return page === undefined ? undefined : { page, prefix, number: Number(number) }
}

/** A reference out of what was typed: "Meno 82B" is 82b. */
export const typedRef = (typed: string) => /\S+$/.exec(typed.trim().toLowerCase())?.[0] ?? ""

/**
 * The passage to read for a reference. One place is read with the page around it, and a range as it is.
 * A text with headings starts at its first one. Any other starts where the learner says.
 */
export const passageFor = (source: SourceView | undefined, ref: string | undefined): string | undefined => {
  if (ref === undefined) return source?.referenceScheme === "heading" ? "sec-1" : undefined
  return RANGE.test(ref) ? ref : (pageOf(ref)?.page ?? ref)
}

/** Where the text reads on from: the rest of a page too long for one answer, or the next page. */
export const readsOn = (view: typeof PassageView.Type): string | undefined => {
  // lint-allow separator: a range as the server reads it, and never shown
  if (view.nextRef !== null) return `${view.nextRef}-${pageOf(view.nextRef)?.page ?? view.nextRef}`
  const last = pageOf(view.units.at(-1)?.ref ?? "")
  return last === undefined ? undefined : `${last.prefix}${last.number + 1}`
}

/** The page before this passage. `undefined` at the start. */
export const readsBack = (view: typeof PassageView.Type): string | undefined => {
  const first = pageOf(view.units[0]?.ref ?? "")
  return first === undefined || first.number <= 1 ? undefined : `${first.prefix}${first.number - 1}`
}

/** A text's facts, leaving out the ones it doesn't have. */
export const detailsOf = ({ edition, licence, translator }: SourceView) => ({
  edition,
  ...(translator === "" ? {} : { translator }),
  ...(licence === "" ? {} : { licence })
})
