/** A way to another page. Use `Pressable` for anything that changes something. */
import type { Emphasis } from "./action.ts"
import type { IconName } from "./icon.ts"

export interface NavLinkOptions {
  readonly label: string
  /** Where it goes. Print it from the typed route. */
  readonly href: string
  /** True for the page the learner is on. */
  readonly current?: boolean
  /** Makes it look like a button. Without one it's underlined text. Never `danger`: a link loses nothing (decision 16). */
  readonly emphasis?: Exclude<Emphasis, "danger">
  readonly icon?: IconName
}
