import type { PressableOptions } from "@tutor/design-system/options"
import type { PageLink } from "../page/page.logic.ts"

/** Who is looking: the one who made it, someone learning it, or someone who found it. */
export type CourseViewer = "owner" | "learner" | "visitor"

export type CourseVisibility = "private" | "link" | "public"

export interface CourseHeaderOptions<M> {
  readonly title: string
  readonly description?: string
  readonly viewer: CourseViewer
  /** Who made it: "Ada Lovelace". The owner sees "You". */
  readonly owner: string
  readonly visibility: CourseVisibility
  readonly version: number
  /** The page above: "Courses". iOS leaves it out, since its navigation bar goes back. */
  readonly back?: PageLink
  /** The one main thing to do here. */
  readonly onStart: M
  /** Changing the skill map. Only the owner has it, and it's never the main button. */
  readonly onEdit?: M
}

const visibilityWords: Record<CourseVisibility, string> = {
  private: "Only you",
  link: "Anyone with the link",
  public: "Everyone"
}

const startWords: Record<CourseViewer, string> = {
  owner: "Start a session",
  learner: "Go on learning",
  visitor: "Start this course"
}

/** Who made it, who can see it, and which version, each in its own place. */
export const courseFacts = <M>(
  o: Pick<CourseHeaderOptions<M>, "viewer" | "owner" | "visibility" | "version">
): ReadonlyArray<{
  readonly key: "owner" | "visibility" | "version"
  readonly label: string
  readonly value: string
}> => [
  { key: "owner", label: "Made by", value: o.viewer === "owner" ? "You" : o.owner },
  { key: "visibility", label: "Shared with", value: visibilityWords[o.visibility] },
  { key: "version", label: "Version", value: String(o.version) }
]

/** One primary at most, and it comes last, where the eye ends. */
export const courseActions = <M>(o: CourseHeaderOptions<M>): ReadonlyArray<PressableOptions<M>> => [
  ...(o.viewer === "owner" && o.onEdit !== undefined ? [{ label: "Edit the map", onPress: o.onEdit }] : []),
  { label: startWords[o.viewer], emphasis: "primary", onPress: o.onStart }
]
