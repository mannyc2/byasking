import type { Fact } from "@tutor/design-system/options"
import { type Visibility, visibilityWords } from "../share-course/share-course.logic.ts"

/** A course to open: one line of several, or a tile on a shelf of three at most. */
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

export const courseFacts = (o: CourseCardOptions): ReadonlyArray<Fact<string>> => [
  ...(o.owner === undefined ? [] : [{ label: "By", value: o.owner }]),
  { label: "Skills", value: String(o.skills) },
  { label: "Sources", value: String(o.sources) },
  { label: "Visibility", value: visibilityWords[o.visibility] }
]

/** Several cards have an "Open", so a screen reader hears which one it is. */
export const openName = ({ title }: Pick<CourseCardOptions, "title">): string => `Open ${title}`
