import type { PressableOptions } from "@tutor/design-system/options"
import type { PageLink } from "../page/page.logic.ts"

/** Who is looking: the one who made it, someone learning it, or someone who found it. */
export type CourseViewer = "owner" | "learner" | "visitor"

export interface CourseHeaderOptions<M> {
  readonly title: string
  readonly description?: string
  readonly viewer: CourseViewer
  /** The page above: "Courses". iOS leaves it out, since its navigation bar goes back. */
  readonly back?: PageLink
  /** The one main thing to do here. */
  readonly onStart: M
  /** Changing the course. Only the owner has it, and it's never the main button. */
  readonly onEdit?: M
  /** The same, on a page of its own. */
  readonly editHref?: string
  /** Letting others open it. Only the owner has it. */
  readonly onShare?: M
}

export const EDIT_COURSE = "Edit"

const startWords: Record<CourseViewer, string> = {
  owner: "Start a session",
  learner: "Go on learning",
  visitor: "Start this course"
}

/** One primary at most, and it comes last, where the eye ends. */
export const courseActions = <M>(o: CourseHeaderOptions<M>): ReadonlyArray<PressableOptions<M>> => [
  ...(o.viewer === "owner" && o.onEdit !== undefined
    ? [{ label: EDIT_COURSE, icon: "studio" as const, onPress: o.onEdit }]
    : []),
  ...(o.viewer === "owner" && o.onShare !== undefined
    ? [{ label: "Share", icon: "share" as const, onPress: o.onShare }]
    : []),
  { label: startWords[o.viewer], emphasis: "primary", icon: "play", onPress: o.onStart }
]
