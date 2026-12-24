/** Public courses, found by what they teach. */
import type { NoticeAction, TextFieldOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import type { CourseCardOptions } from "../course-card/course-card.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { counted } from "../words.logic.ts"

export const CourseBrowserState = Schema.Literals(["loading", "ready", "empty"])
export type CourseBrowserState = typeof CourseBrowserState.Type

export interface CourseResult extends Omit<CourseCardOptions, "layout"> {
  readonly key: string
}

export interface CourseBrowserOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: CourseBrowserState
  readonly query: string
  /** How many there are in all, of which `courses` may be the first few. */
  readonly count: number
  readonly courses: ReadonlyArray<CourseResult>
  /** Sent on each key, so the page waits for a pause before it looks. */
  readonly onQuery: (query: string) => M
  /** Starting a course of one's own, for when nothing fits. */
  readonly start: NoticeAction<M>
}

export type CourseSearchOptions<M> = Pick<CourseBrowserOptions<M>, "key" | "query" | "onQuery">

export const searchField = <M>({ key, onQuery, query }: CourseSearchOptions<M>): TextFieldOptions<M> => ({
  key: `${key}:search`,
  label: "Find a course",
  placeholder: "Virtue, recursion, the Meno",
  kind: "search",
  value: query,
  onUpdate: onQuery
})

/** The results in words: "14 public courses match virtue". */
export const resultWords = ({
  count,
  query,
  state
}: Pick<CourseBrowserOptions<unknown>, "count" | "query" | "state">): string => {
  if (state === "loading") return "Looking for courses"
  const sought = query.trim()
  const courses = counted(count, "public course")
  return sought === "" ? courses : `${courses} ${count === 1 ? "matches" : "match"} ${sought}`
}

export const noCourses = <M>({
  query,
  start
}: Pick<CourseBrowserOptions<M>, "query" | "start">): EmptyStateOptions<M> => ({
  title: query.trim() === "" ? "No public courses yet" : `No public courses match ${query.trim()}`,
  body: "Say what you want to learn, and the tutor makes a course of your own.",
  action: start
})

/** What screen readers hear as the results change. */
export const spokenResults = (o: CourseBrowserOptions<unknown>): string =>
  o.state === "empty" ? noCourses(o).title : resultWords(o)

/** On a phone and in the terminal. Covers are found by eye, so a few are tiles, and more than that a list to read down. */
export const cardLayout = ({ courses }: Pick<CourseBrowserOptions<unknown>, "courses">): "row" | "tile" =>
  courses.length <= 12 ? "tile" : "row"

export const loadingCards = ["first", "second", "third"] as const
