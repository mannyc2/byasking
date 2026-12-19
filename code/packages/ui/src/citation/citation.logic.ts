import type { PeekOptions } from "@tutor/design-system/options"
import type { PageLink } from "../page/page.logic.ts"

/** A reference to a source, with the passage one press away. It sits after the words it backs. */
export interface CitationOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** "85d", or "Meno 85d" where the source isn't clear from around it. */
  readonly label: string
  /** The source and the place in it: "Meno 85d". */
  readonly title: string
  /** The words themselves. Left out when this course doesn't share the source's text. */
  readonly passage?: string
  /** Where to read on from there. */
  readonly reader?: PageLink
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
}

export const citation = <M>({ key, label, onToggle, open, title }: CitationOptions<M>): PeekOptions<M> => ({
  key,
  label,
  look: "chip",
  title,
  hover: true,
  open,
  onToggle
})

export const NOT_SHARED = "The text of this source isn't shared in this course, so only the reference shows."
