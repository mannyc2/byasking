import type { MetaItem } from "../meta/meta.logic.ts"
import { type Visibility, visibilityWords } from "../share-course/share-course.logic.ts"

/** A course to open, under its cover: a tile on a shelf, or one row of many. */
export interface CourseCardOptions {
  readonly layout?: "row" | "tile"
  readonly title: string
  /** What it teaches, in a line. */
  readonly description: string
  readonly skills: number
  readonly sources: number
  readonly visibility: Visibility
  /** Whose it is. Left out on the learner's own. */
  readonly owner?: string | undefined
  /** How far the learner is, in words: "6 of 12 skills at their level". */
  readonly progress?: string | undefined
  readonly href: string
}

/** How big it is, whose, and who can see it. */
export const courseMeta = (o: CourseCardOptions): ReadonlyArray<MetaItem> => [
  ...(o.owner === undefined ? [] : [{ icon: "user" as const, label: "By", words: o.owner }]),
  { icon: "map", words: o.skills === 1 ? "1 skill" : `${o.skills} skills` },
  ...(o.sources === 0 ? [] : [{ icon: "note" as const, words: o.sources === 1 ? "1 source" : `${o.sources} sources` }]),
  { icon: o.visibility === "private" ? "lock" : "share", label: "Visibility", words: visibilityWords[o.visibility] }
]

/** The title is the link, and a screen reader hears what it does. */
export const openName = ({ title }: Pick<CourseCardOptions, "title">): string => `Open ${title}`
