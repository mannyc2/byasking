/** What frames a screen: its header, its sections, and what stands in for a section with nothing to show. */
import type { IconName, NoticeAction, PressableOptions } from "@tutor/design-system/options"

export interface PageLink {
  readonly label: string
  readonly href: string
}

export interface PageHeaderOptions {
  readonly title: string
  readonly description?: string
  /** The page above this one: "Courses". iOS leaves it out, since its navigation bar already goes back. */
  readonly back?: PageLink
  /** For a page about a course, its title, which picks the cover drawn beside the heading. */
  readonly emblem?: string
}

export interface SectionOptions {
  readonly title: string
  /** A line under it: "38 skills across 4 courses." */
  readonly detail?: string
  /** Where the rest of it is: "All courses". */
  readonly link?: PageLink
}

/** Nothing here yet: what will be, and what to do about it. */
export interface EmptyStateOptions<M> {
  readonly title: string
  /** Its heading's level: 3 inside a section, 2 straight under the page's own heading. */
  readonly level?: 2 | 3
  /** What will fill it. */
  readonly body: string
  /** Of the thing that isn't here yet. */
  readonly icon?: IconName
  /** The main way on, when that's a page. It goes before the action. */
  readonly link?: PageLink | undefined
  readonly action?: NoticeAction<M> | undefined
}

/** `missing` is something that isn't there, or that the learner may not see. */
export type LoadFailure = "offline" | "failed" | "missing"

export interface ErrorStateOptions<M> {
  readonly cause: LoadFailure
  /** What didn't load, mid-sentence: "your courses". */
  readonly what: string
  /** Not for `missing`, where trying again finds the same nothing. */
  readonly onRetry?: M
  readonly retrying?: boolean
  /** Somewhere that does work: "Your courses". */
  readonly link?: PageLink
}

export const errorWords = ({
  cause,
  what
}: Pick<ErrorStateOptions<unknown>, "cause" | "what">): { readonly title: string; readonly body: string } => {
  switch (cause) {
    case "offline":
      return { title: `Couldn't load ${what}`, body: "You're offline. Connect, then try again." }
    case "failed":
      return { title: `Couldn't load ${what}`, body: "The tutor couldn't be reached. Try again in a minute." }
    case "missing":
      return { title: `Couldn't find ${what}`, body: "It may have been removed, or it isn't shared with you." }
  }
}

export const retryButton = <M>({
  cause,
  onRetry,
  retrying = false
}: ErrorStateOptions<M>): PressableOptions<M> | undefined =>
  onRetry === undefined || cause === "missing"
    ? undefined
    : { label: retrying ? "Trying again" : "Try again", disabled: retrying, onPress: onRetry }
