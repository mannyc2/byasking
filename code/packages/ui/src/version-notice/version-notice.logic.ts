import type { PressableOptions } from "@tutor/design-system/options"

/**
 * The owner has changed a course the learner is in. It sits in the page and
 * waits: the course they have keeps working until they switch, or for good.
 */
export interface VersionNoticeOptions<M> {
  /** What changed, a line each: "Two new skills on recollection". */
  readonly changes: ReadonlyArray<string>
  /** What switching does to what they've learnt: "Your levels and reviews stay." */
  readonly kept?: string | undefined
  readonly switching?: boolean
  readonly onSwitch: M
  readonly onLater: M
}

export const versionTitle = "A newer version of this course is available"

/** Neither is primary: the lesson is what the page is for. */
export const versionActions = <M>({
  onLater,
  onSwitch,
  switching = false
}: VersionNoticeOptions<M>): ReadonlyArray<PressableOptions<M>> => [
  { label: switching ? "Switching" : "Switch to newer version", disabled: switching, onPress: onSwitch },
  { label: "Later", emphasis: "bare", disabled: switching, onPress: onLater }
]
