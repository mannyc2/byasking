/** A way to another page. Use `Pressable` for anything that changes something. */
import type { Emphasis, PressSize } from "./action.ts"
import type { IconName } from "./icon.ts"

export interface NavLinkOptions {
  readonly label: string
  /** Where it goes. Print it from the typed route. */
  readonly href: string
  /** True for the page the learner is on. */
  readonly current?: boolean
  /** Makes it look like a button. Without one it's underlined text. Never `danger`: a link loses nothing (decision 16). */
  readonly emphasis?: Exclude<Emphasis, "danger">
  /** Only with an `emphasis`. */
  readonly size?: PressSize
  readonly icon?: IconName
  /** The words go to screen readers alone. For the few icons everybody knows, and only with an `emphasis`. */
  readonly iconOnly?: boolean
  /** Puts the icon after the words: a way on. */
  readonly iconAfter?: boolean
  /** Fills its row, with the words at the start: an entry in a list of places to go. */
  readonly row?: boolean
}
