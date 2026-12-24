/** An icon with a place of its own, for something that has no picture: a setting, a file, what a panel is about. */
import type { IconName } from "@tutor/design-system/options"

export interface TileOptions {
  /** Only to look at: the words beside it say what it is. */
  readonly icon: IconName
  readonly size?: "regular" | "large"
  /**
   * `tint` leads a heading. `quiet` is for a row in a list, where a tint on each would be loud. `solid` is for a
   * tinted panel, where a tint wouldn't show.
   */
  readonly tone?: "tint" | "quiet" | "solid"
}
