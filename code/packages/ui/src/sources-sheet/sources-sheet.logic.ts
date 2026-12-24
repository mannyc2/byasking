import type { NavLinkOptions, SheetOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import type { CitationOptions } from "../citation/citation.logic.ts"
import type { PassageOptions } from "../passage/passage.logic.ts"
import type { SourceDetails } from "../source-list/source-list.logic.ts"

export const SourcesSheetState = Schema.Literals(["closed", "open", "loading"])
export type SourcesSheetState = typeof SourcesSheetState.Type

/** The passage behind a citation, with the stage still in view. */
export interface SourcesSheetOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `sideSheet` leaves the page in use beside it, where the window is wide enough. */
  readonly form: "sideSheet" | "bottomSheet"
  readonly state: SourcesSheetState
  /** The source and the place in it: "Meno 82b to 82c". */
  readonly title: string
  readonly details: SourceDetails
  /** Left out when this course doesn't share the source's text. */
  readonly passage?: Omit<PassageOptions<M>, "extent"> | undefined
  /** What else the beat cites. */
  readonly cited?: ReadonlyArray<CitationOptions<M>>
  /** The reader, at this passage. */
  readonly reader?: string | undefined
  readonly onClose: M
}

export const sourcesSheet = <M>(
  o: SourcesSheetOptions<M>
): { readonly sheet: SheetOptions<M>; readonly reader: NavLinkOptions | undefined } => ({
  sheet: {
    key: o.key,
    open: o.state !== "closed",
    title: o.title,
    beside: o.form === "sideSheet",
    onClose: o.onClose
  },
  reader:
    o.reader === undefined || o.passage === undefined
      ? undefined
      : { label: "Open in reader", href: o.reader, emphasis: "soft", icon: "courses" }
})
